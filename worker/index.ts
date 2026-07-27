/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

type ReminderProfile={timezone?:string;language?:string;medicationReminders?:boolean;dailyCheckInReminders?:boolean;medicines?:Array<{brand:string;category:string;reminder?:boolean;reminderTime?:string;nextDoseDate?:string}>};
type PushRow={endpoint:string;p256dh:string;auth:string;timezone:string;user_id:string;payload:string|null};

async function sendDueReminders(env:Env,scheduledTime:number){
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS push_subscriptions (endpoint TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, timezone TEXT NOT NULL DEFAULT 'UTC', created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS push_deliveries (delivery_key TEXT PRIMARY KEY NOT NULL, sent_at INTEGER NOT NULL)"),
  ]);
  const rows=await env.DB.prepare(`SELECT ps.endpoint,ps.p256dh,ps.auth,ps.timezone,ps.user_id,up.payload FROM push_subscriptions ps JOIN app_users au ON au.id=ps.user_id LEFT JOIN user_profiles up ON up.email=au.email`).all<PushRow>();
  for(const row of rows.results){
    if(!row.payload)continue;let profile:ReminderProfile;try{profile=JSON.parse(row.payload)}catch{continue}
    const zone=row.timezone||profile.timezone||"UTC",now=new Date(scheduledTime),parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now),part=(type:string)=>parts.find(item=>item.type===type)?.value||"";
    const localDate=`${part("year")}-${part("month")}-${part("day")}`,clock=`${part("hour")}:${part("minute")}`;
    if(profile.dailyCheckInReminders!==false&&clock==="08:00"){
      const messages:Record<string,{title:string;body:string}>={
        en:{title:"LibreAer daily check-in",body:"How are you doing today? It’s time to check in."},
        hi:{title:"LibreAer दैनिक जाँच",body:"आज आप कैसे हैं? आज की जाँच का समय हो गया है।"},
        te:{title:"LibreAer రోజువారీ చెక్-ఇన్",body:"ఈ రోజు మీరు ఎలా ఉన్నారు? చెక్-ఇన్ చేయాల్సిన సమయం వచ్చింది."},
        es:{title:"Control diario de LibreAer",body:"¿Cómo se siente hoy? Es hora de registrar su control diario."},
      },message=messages[profile.language||"en"]||messages.en,tag=`daily-check-in:${localDate}`,key=`${row.user_id}:${row.endpoint}:${tag}`,seen=await env.DB.prepare("SELECT 1 AS found FROM push_deliveries WHERE delivery_key=?").bind(key).first();
      if(!seen){
        const subscription:PushSubscription={endpoint:row.endpoint,expirationTime:null,keys:{p256dh:row.p256dh,auth:row.auth}};
        try{const payload=await buildPushPayload({data:JSON.stringify({...message,tag}),options:{ttl:3600,urgency:"normal"}},subscription,{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY});const response=await fetch(row.endpoint,payload);if(response.ok)await env.DB.prepare("INSERT INTO push_deliveries (delivery_key,sent_at) VALUES (?,?)").bind(key,Date.now()).run();else if(response.status===404||response.status===410)await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(row.endpoint).run()}catch(error){console.error("Daily check-in push failed",error)}
      }
    }
    if(profile.medicationReminders===false)continue;
    for(const medicine of profile.medicines||[]){
      let title="",body="",tag="";
      if(medicine.reminder&&medicine.reminderTime===clock){title=`${medicine.brand.split(" /")[0]} is due`;body="It is time to take your scheduled medication.";tag=`daily:${medicine.brand}:${localDate}`}
      if(medicine.nextDoseDate&&clock==="09:00"){const days=Math.round((new Date(`${medicine.nextDoseDate}T12:00:00Z`).getTime()-new Date(`${localDate}T12:00:00Z`).getTime())/86400000);if(days===2||days===1){title=`${medicine.brand.split(" /")[0]} is due in ${days===2?"48":"24"} hours`;body="Please carry your EpiPen with you.";tag=`biologic:${medicine.brand}:${medicine.nextDoseDate}:${days}`}}
      if(!title)continue;if(medicine.category.includes("ICS"))body+=" Rinse your mouth with water and spit after use.";
      const key=`${row.user_id}:${row.endpoint}:${tag}`,seen=await env.DB.prepare("SELECT 1 AS found FROM push_deliveries WHERE delivery_key=?").bind(key).first();if(seen)continue;
      const subscription:PushSubscription={endpoint:row.endpoint,expirationTime:null,keys:{p256dh:row.p256dh,auth:row.auth}};
      try{const payload=await buildPushPayload({data:JSON.stringify({title,body,tag}),options:{ttl:3600,urgency:"high"}},subscription,{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY});const response=await fetch(row.endpoint,payload);if(response.ok)await env.DB.prepare("INSERT INTO push_deliveries (delivery_key,sent_at) VALUES (?,?)").bind(key,Date.now()).run();else if(response.status===404||response.status===410)await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(row.endpoint).run()}catch(error){console.error("Push reminder failed",error)}
    }
  }
  await env.DB.prepare("DELETE FROM push_deliveries WHERE sent_at < ?").bind(Date.now()-120*86400000).run();
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
  async scheduled(controller:{scheduledTime:number},env:Env,ctx:ExecutionContext){ctx.waitUntil(sendDueReminders(env,controller.scheduledTime))},
};

export default worker;
