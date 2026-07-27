"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AppLanguage,
  LANGUAGE_OPTIONS,
  useAutoTranslate,
} from "./translations";

type Screen = "today" | "questionnaires" | "rescue" | "review" | "preferences";
type Feeling = "good" | "some" | "hard";
type ThemeMode = "day" | "night" | "auto";
type AuthUser = { id: string; email: string; username: string };
type Patient = {
  username: string;
  name: string;
  gender: string;
  age: string;
  diagnosis: string;
  smoking: string;
  email: string;
  eosinophils: string;
};
type Inhaler = {
  brand: string;
  generic: string;
  category: string;
  frequency: string;
  diseases: string;
  dose?: string;
};
type AddedInhaler = Inhaler & {
  prn: boolean;
  reminder: boolean;
  reminderTime: string;
  nextDoseDate?: string;
  lastDoseDate?: string;
  doseTaken?: string;
};
type ScoreRecord = { kind: "ACT" | "CAT"; score: number; createdAt: string };
type RescueRecord = {
  medicine: string;
  category: string;
  createdAt: string;
  kind?: "scheduled" | "prn" | "rescue" | "steroid";
};
type FeelingRecord = { feeling: Feeling; createdAt: string };
type PulmonaryRecord = { kind: "FEV1" | "PEFR"; value: number; date: string };
type ForecastWarning = {
  label: string;
  detail: string;
  level: "watch" | "caution";
};
type SymptomCheck = {
  moreBreathless: boolean;
  nightWaking: boolean;
  moreInhaler: boolean;
  limitedActivities: boolean;
};
type HardCheck = {
  veryBreathless: boolean;
  shortRelief: boolean;
  cannotSpeak: boolean;
  blueGray: boolean;
};

const FACES: Record<Feeling, string> = { good: "😊", some: "😐", hard: "☹️" };
const ORAL_STEROIDS = [
  { name: "Prednisone", forms: "Tablets: 1, 2.5, 5, 10, 20, 50 mg; oral solution" },
  { name: "Prednisolone", forms: "Tablets and oral solutions, including 10–25 mg per 5 mL" },
  { name: "Methylprednisolone", forms: "Tablets: 2, 4, 8, 16, 32 mg" },
  { name: "Dexamethasone", forms: "Tablets: 0.5, 0.75, 1, 1.5, 2, 4, 6 mg; oral solution" },
  { name: "Hydrocortisone", forms: "Tablets: 5, 10, 20 mg" },
  { name: "Cortisone acetate", forms: "Tablets: 25 mg" },
  { name: "Deflazacort", forms: "Tablets: 6, 18, 30, 36 mg; oral suspension" },
] as const;
const emptyPatient: Patient = {
  username: "",
  name: "",
  gender: "",
  age: "",
  diagnosis: "Asthma",
  smoking: "Never smoked",
  email: "",
  eosinophils: "",
};
type ScoreItem = {
  label: string;
  low: string;
  high: string;
  options?: string[];
};
const ACT_ITEMS: ScoreItem[] = [
  {
    label:
      "During the last 4 weeks, how much of the time has your asthma kept you from getting as much done at work, school or home?",
    low: "All of the time",
    high: "None of the time",
    options: [
      "All of the time",
      "Most of the time",
      "Some of the time",
      "A little of the time",
      "None of the time",
    ],
  },
  {
    label:
      "During the last 4 weeks, how often have you had shortness of breath?",
    low: "More than once a day",
    high: "Not at all",
    options: [
      "More than once a day",
      "Once a day",
      "3 to 6 times a week",
      "Once or twice a week",
      "Not at all",
    ],
  },
  {
    label:
      "During the last 4 weeks, how often have your asthma symptoms woken you at night or earlier than usual?",
    low: "4 or more nights a week",
    high: "Not at all",
    options: [
      "4 or more nights a week",
      "2 to 3 nights a week",
      "Once a week",
      "Once or twice",
      "Not at all",
    ],
  },
  {
    label:
      "During the last 4 weeks, how often have you used your rescue inhaler or nebulizer medication?",
    low: "3 or more times per day",
    high: "Not at all",
    options: [
      "3 or more times per day",
      "Once or twice per day",
      "2 or 3 times per week",
      "Once a week or less",
      "Not at all",
    ],
  },
  {
    label: "How would you rate your asthma control during the last 4 weeks?",
    low: "Not controlled at all",
    high: "Completely controlled",
    options: [
      "Not controlled at all",
      "Poorly controlled",
      "Somewhat controlled",
      "Well controlled",
      "Completely controlled",
    ],
  },
];
const CAT_ITEMS: ScoreItem[] = [
  { label: "Cough", low: "I never cough", high: "I cough all the time" },
  {
    label: "Phlegm (mucus)",
    low: "I have no phlegm in my chest at all",
    high: "My chest is completely full of phlegm",
  },
  {
    label: "Chest tightness",
    low: "My chest does not feel tight at all",
    high: "My chest feels very tight",
  },
  {
    label: "Breathlessness",
    low: "When I walk up a hill or one flight of stairs I am not breathless",
    high: "When I walk up a hill or one flight of stairs I am very breathless",
  },
  {
    label: "Activities at home",
    low: "I am not limited doing any activities at home",
    high: "I am very limited doing activities at home",
  },
  {
    label: "Confidence leaving home",
    low: "I am confident leaving my home despite my lung condition",
    high: "I am not at all confident leaving my home because of my lung condition",
  },
  {
    label: "Sleep",
    low: "I sleep soundly",
    high: "I don’t sleep soundly because of my lung condition",
  },
  {
    label: "Energy",
    low: "I have lots of energy",
    high: "I have no energy at all",
  },
];
const INHALERS: Inhaler[] = [
  {
    brand: "Ventolin HFA / ProAir HFA / Proventil HFA",
    generic: "albuterol sulfate",
    category: "SABA",
    frequency: "As needed",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Xopenex HFA",
    generic: "levalbuterol tartrate",
    category: "SABA",
    frequency: "As needed",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Airsupra",
    generic: "albuterol + budesonide",
    category: "ICS–SABA",
    frequency: "As needed",
    diseases: "Asthma",
  },
  {
    brand: "Combivent Respimat",
    generic: "ipratropium + albuterol",
    category: "SAMA–SABA",
    frequency: "4 times daily",
    diseases: "COPD",
  },
  {
    brand: "Arnuity Ellipta",
    generic: "fluticasone furoate",
    category: "ICS",
    frequency: "Once daily",
    diseases: "Asthma",
  },
  {
    brand: "Flovent HFA",
    generic: "fluticasone propionate",
    category: "ICS",
    frequency: "Twice daily",
    diseases: "Asthma",
  },
  {
    brand: "Pulmicort Flexhaler",
    generic: "budesonide",
    category: "ICS",
    frequency: "Twice daily",
    diseases: "Asthma",
  },
  {
    brand: "QVAR RediHaler",
    generic: "beclomethasone dipropionate",
    category: "ICS",
    frequency: "Twice daily",
    diseases: "Asthma",
  },
  {
    brand: "Advair Diskus / HFA",
    generic: "fluticasone propionate + salmeterol",
    category: "ICS–LABA",
    frequency: "Twice daily",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Breo Ellipta",
    generic: "fluticasone furoate + vilanterol",
    category: "ICS–LABA",
    frequency: "Once daily",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Dulera",
    generic: "mometasone + formoterol",
    category: "ICS–LABA",
    frequency: "Twice daily",
    diseases: "Asthma",
  },
  {
    brand: "Symbicort / Breyna",
    generic: "budesonide + formoterol",
    category: "ICS–LABA",
    frequency: "Twice daily",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Spiriva HandiHaler / Respimat",
    generic: "tiotropium bromide",
    category: "LAMA",
    frequency: "Once daily",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Incruse Ellipta",
    generic: "umeclidinium",
    category: "LAMA",
    frequency: "Once daily",
    diseases: "COPD",
  },
  {
    brand: "Anoro Ellipta",
    generic: "umeclidinium + vilanterol",
    category: "LAMA–LABA",
    frequency: "Once daily",
    diseases: "COPD",
  },
  {
    brand: "Stiolto Respimat",
    generic: "tiotropium + olodaterol",
    category: "LAMA–LABA",
    frequency: "Once daily",
    diseases: "COPD",
  },
  {
    brand: "Breztri Aerosphere",
    generic: "budesonide + glycopyrrolate + formoterol",
    category: "ICS–LAMA–LABA",
    frequency: "Twice daily",
    diseases: "COPD",
  },
  {
    brand: "Trelegy Ellipta",
    generic: "fluticasone furoate + umeclidinium + vilanterol",
    category: "ICS–LAMA–LABA",
    frequency: "Once daily",
    diseases: "Asthma, COPD",
  },
  {
    brand: "Xolair",
    generic: "omalizumab",
    category: "Anti-IgE biologic",
    frequency: "Every 2 or 4 weeks",
    diseases: "Allergic asthma",
  },
  {
    brand: "Nucala",
    generic: "mepolizumab",
    category: "Anti-IL-5 biologic",
    frequency: "Every 4 weeks",
    diseases: "Eosinophilic asthma, COPD",
  },
  {
    brand: "Cinqair",
    generic: "reslizumab",
    category: "Anti-IL-5 biologic",
    frequency: "Every 4 weeks (IV)",
    diseases: "Eosinophilic asthma",
  },
  {
    brand: "Fasenra",
    generic: "benralizumab",
    category: "Anti-IL-5R biologic",
    frequency: "Every 4 weeks, then every 8 weeks",
    diseases: "Eosinophilic asthma",
  },
  {
    brand: "Dupixent",
    generic: "dupilumab",
    category: "Anti-IL-4R biologic",
    frequency: "Every 2 weeks",
    diseases: "Eosinophilic or steroid-dependent asthma, COPD",
  },
  {
    brand: "Tezspire",
    generic: "tezepelumab-ekko",
    category: "Anti-TSLP biologic",
    frequency: "Every 4 weeks",
    diseases: "Severe asthma",
  },
  {
    brand: "Azithromycin",
    generic: "azithromycin",
    category: "Macrolide (off-label COPD prevention)",
    dose: "250 mg daily or 500 mg three times weekly",
    frequency: "Once daily or 3 times weekly",
    diseases: "Selected COPD patients prone to exacerbations",
  },
  {
    brand: "Daliresp",
    generic: "roflumilast",
    category: "PDE-4 inhibitor",
    dose: "500 mcg tablet",
    frequency: "Once daily",
    diseases: "Severe COPD with chronic bronchitis and exacerbation history",
  },
  {
    brand: "Ohtuvayre",
    generic: "ensifentrine",
    category: "PDE-3/PDE-4 inhibitor",
    dose: "3 mg/2.5 mL by jet nebulizer",
    frequency: "Twice daily",
    diseases: "COPD maintenance",
  },
];

export default function Home() {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>("today");
  const [menu, setMenu] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [language, setLanguage] = useState<AppLanguage>("en");
  useAutoTranslate(language, ready);
  const [patient, setPatient] = useState<Patient>(emptyPatient);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [feeling, setFeeling] = useState<Feeling>("good");
  const [medicines, setMedicines] = useState<AddedInhaler[]>([]);
  const [addingMedicine, setAddingMedicine] = useState(false);
  const [search, setSearch] = useState("");
  const [customMedicineModal, setCustomMedicineModal] = useState(false);
  const [customTrade, setCustomTrade] = useState("");
  const [customGeneric, setCustomGeneric] = useState("");
  const [customCategory, setCustomCategory] = useState("ICS");
  const [customFrequency, setCustomFrequency] = useState("Once daily");
  const [configuringMedicine, setConfiguringMedicine] =
    useState<Inhaler | null>(null);
  const [medicineFrequency, setMedicineFrequency] = useState("");
  const [medicineDoseTaken, setMedicineDoseTaken] = useState("");
  const [medicinePrn, setMedicinePrn] = useState(false);
  const [medicineReminder, setMedicineReminder] = useState(false);
  const [medicineReminderTime, setMedicineReminderTime] = useState("08:00");
  const [pendingBiologicDose, setPendingBiologicDose] =
    useState<AddedInhaler | null>(null);
  const [lastDoseDate, setLastDoseDate] = useState("");
  const [nextDoseDate, setNextDoseDate] = useState("");
  const [scores, setScores] = useState<ScoreRecord[]>([]);
  const [rescueLogs, setRescueLogs] = useState<RescueRecord[]>([]);
  const [rescueModal, setRescueModal] = useState(false);
  const [steroidModal, setSteroidModal] = useState(false);
  const [steroidName, setSteroidName] = useState("Prednisone");
  const [steroidDose, setSteroidDose] = useState("");
  const [steroidFrequency, setSteroidFrequency] = useState("Once daily");
  const [feelingLogs, setFeelingLogs] = useState<FeelingRecord[]>([]);
  const [pulmonaryRecords, setPulmonaryRecords] = useState<PulmonaryRecord[]>(
    [],
  );
  const [forecastWarnings, setForecastWarnings] = useState<ForecastWarning[]>(
    [],
  );
  const [rinseReminders, setRinseReminders] = useState(true);
  const [medicationReminders, setMedicationReminders] = useState(true);
  const [dailyCheckInReminders, setDailyCheckInReminders] = useState(true);
  const [rinseMedicine, setRinseMedicine] = useState("");
  const [themeMode, setThemeMode] = useState<ThemeMode>("auto");
  const [symptomModal, setSymptomModal] = useState(false);
  const [symptomCheck, setSymptomCheck] = useState<SymptomCheck>({
    moreBreathless: false,
    nightWaking: false,
    moreInhaler: false,
    limitedActivities: false,
  });
  const [safetyAlert, setSafetyAlert] = useState("");
  const [hardModal, setHardModal] = useState(false);
  const [hardCheck, setHardCheck] = useState<HardCheck>({
    veryBreathless: false,
    shortRelief: false,
    cannotSpeak: false,
    blueGray: false,
  });
  const [planModal, setPlanModal] = useState<"some" | "hard" | null>(null);
  const [act, setAct] = useState([3, 3, 3, 3, 3]);
  const [cat, setCat] = useState([0, 0, 0, 0, 0, 0, 0, 0]);
  const [edVisits, setEdVisits] = useState(0);
  const [hospitalizations, setHospitalizations] = useState(0);
  const [intubations, setIntubations] = useState(0);
  const [exacerbations, setExacerbations] = useState(0);
  const [aqi, setAqi] = useState<number | null>(null);
  const [temperature, setTemperature] = useState<number | null>(null);
  const [pollen, setPollen] = useState<number | null>(null);
  const [aqiState, setAqiState] = useState("Location not connected");
  useEffect(() => {
    const marker = "libreaer-full-reset-2026-07-22";
    if (localStorage.getItem(marker) !== "done") {
      Object.keys(localStorage)
        .filter((key) => key.startsWith("libreaer-"))
        .forEach((key) => localStorage.removeItem(key));
      localStorage.setItem(marker, "done");
    }
  }, []);
  useEffect(() => {
    const saved = localStorage.getItem(
      "libreaer-language",
    ) as AppLanguage | null;
    if (saved && LANGUAGE_OPTIONS.some(([code]) => code === saved))
      setLanguage(saved);
  }, []);
  useEffect(() => {
    localStorage.setItem("libreaer-language", language);
  }, [language]);
  useEffect(() => {
    const apply = () => {
      const hour = new Date().getHours(),
        theme =
          themeMode === "auto"
            ? hour >= 20 || hour < 6
              ? "night"
              : "day"
            : themeMode;
      document.documentElement.dataset.theme = theme;
    };
    apply();
    const timer = window.setInterval(apply, 60000);
    return () => window.clearInterval(timer);
  }, [themeMode]);

  useEffect(() => {
    let active = true;
    (async () => {
      const useLocalProfile = () => {
        const localUser: AuthUser = {
          id: "device-local",
          username: "device_local",
          email: "",
        };
        setAuthUser(localUser);
        const saved = localStorage.getItem("libreaer-local-profile");
        if (!saved) return;
        try {
          const v = JSON.parse(saved);
          setPatient({ ...emptyPatient, ...v.patient });
          setProfilePhoto(v.profilePhoto ?? "");
          setFeeling(v.feeling ?? "good");
          setFeelingLogs(v.feelingLogs ?? []);
          setPulmonaryRecords(v.pulmonaryRecords ?? []);
          setMedicines(v.medicines ?? []);
          setScores(v.scores ?? []);
          setRescueLogs(v.rescueLogs ?? []);
          setSymptomCheck(
            v.symptomCheck ?? {
              moreBreathless: false,
              nightWaking: false,
              moreInhaler: false,
              limitedActivities: false,
            },
          );
          setEdVisits(v.edVisits ?? 0);
          setHospitalizations(v.hospitalizations ?? 0);
          setIntubations(v.intubations ?? 0);
          setExacerbations(v.exacerbations ?? 0);
          setRinseReminders(v.rinseReminders ?? true);
          setMedicationReminders(v.medicationReminders ?? true);
          setDailyCheckInReminders(v.dailyCheckInReminders ?? true);
          setThemeMode(v.themeMode ?? "auto");
        } catch {
          localStorage.removeItem("libreaer-local-profile");
        }
      };
      try {
        const authResponse = await fetch("/api/auth", { cache: "no-store" });
        if (!authResponse.ok) {
          if (active) useLocalProfile();
          return;
        }
        const auth = (await authResponse.json()) as { user: AuthUser };
        if (!active) return;
        setAuthUser(auth.user);
        const response = await fetch("/api/profile", { cache: "no-store" }),
          remote = response.ok ? await response.json() : null,
          v = remote?.profile;
        if (v && active) {
          setPatient({
            ...emptyPatient,
            ...v.patient,
            username: auth.user.username,
            email: auth.user.email,
          });
          setProfilePhoto(v.profilePhoto ?? "");
          setFeeling(v.feeling ?? "good");
          setFeelingLogs(
            v.feelingLogs?.length
              ? v.feelingLogs
              : [
                  {
                    feeling: v.feeling ?? "good",
                    createdAt: new Date().toISOString(),
                  },
                ],
          );
          setPulmonaryRecords(v.pulmonaryRecords ?? []);
          setMedicines(v.medicines ?? []);
          setScores(v.scores ?? []);
          setRescueLogs(v.rescueLogs ?? []);
          setSymptomCheck(
            v.symptomCheck ?? {
              moreBreathless: false,
              nightWaking: false,
              moreInhaler: false,
              limitedActivities: false,
            },
          );
          setEdVisits(v.edVisits ?? 0);
          setHospitalizations(v.hospitalizations ?? 0);
          setIntubations(v.intubations ?? 0);
          setExacerbations(v.exacerbations ?? 0);
          setRinseReminders(v.rinseReminders ?? true);
          setMedicationReminders(v.medicationReminders ?? true);
          setDailyCheckInReminders(v.dailyCheckInReminders ?? true);
          setThemeMode(v.themeMode ?? "auto");
        } else if (active) {
          setPatient({
            ...emptyPatient,
            username: auth.user.username,
            email: auth.user.email,
          });
        }
      } catch {
        if (active) useLocalProfile();
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!ready || !authUser) return;
    const profile = {
      patient: {
        ...patient,
        username: authUser.username,
        email: authUser.email,
      },
      profilePhoto,
      feeling,
      feelingLogs,
      pulmonaryRecords,
      medicines,
      scores,
      rescueLogs,
      symptomCheck,
      edVisits,
      hospitalizations,
      intubations,
      exacerbations,
      rinseReminders,
      medicationReminders,
      dailyCheckInReminders,
      language,
      themeMode,
    };
    const timer = window.setTimeout(() => {
      if (authUser.username.startsWith("device_")) {
        localStorage.setItem("libreaer-local-profile", JSON.stringify(profile));
        return;
      }
      fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile }),
      }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    ready,
    authUser,
    patient,
    profilePhoto,
    feeling,
    feelingLogs,
    pulmonaryRecords,
    medicines,
    scores,
    rescueLogs,
    symptomCheck,
    edVisits,
    hospitalizations,
    intubations,
    exacerbations,
    rinseReminders,
    medicationReminders,
    dailyCheckInReminders,
    language,
    themeMode,
  ]);
  useEffect(() => {
    if (
      !ready ||
      !medicationReminders ||
      typeof window === "undefined" ||
      !("Notification" in window)
    )
      return;
    const check = () => {
      const now = new Date(),
        today = now.toDateString(),
        clock = now.toTimeString().slice(0, 5);
      medicines
        .filter((m) => m.reminder && m.reminderTime === clock)
        .forEach((m) => {
          const already = rescueLogs.some(
            (log) =>
              log.medicine === m.brand &&
              new Date(log.createdAt).toDateString() === today &&
              new Date(log.createdAt).toTimeString().slice(0, 5) === clock,
          );
          if (!already && Notification.permission === "granted")
            new Notification(`${m.brand.split(" /")[0]} is due`, {
              body: `Scheduled: ${m.frequency}${m.prn ? " + PRN" : ""}`,
            });
        });
    };
    check();
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [ready, medicationReminders, medicines, rescueLogs]);
  useEffect(() => {
    if (
      !ready ||
      !medicationReminders ||
      typeof window === "undefined" ||
      !("Notification" in window)
    )
      return;
    const check = () => {
      if (Notification.permission !== "granted") return;
      const now = Date.now();
      medicines
        .filter((m) => m.category.includes("biologic") && m.nextDoseDate)
        .forEach((m) => {
          const due = new Date(`${m.nextDoseDate}T09:00:00`).getTime(),
            hours = (due - now) / 3600000;
          [48, 24].forEach((mark) => {
            const key = `${m.brand}:${m.nextDoseDate}:${mark}`,
              sent = JSON.parse(
                localStorage.getItem("libreaer-biologic-reminders") || "[]",
              ) as string[];
            if (hours <= mark && hours > mark - 1 && !sent.includes(key)) {
              new Notification(`${m.brand} is due in ${mark} hours`, {
                body: "Please carry your EpiPen with you.",
              });
              localStorage.setItem(
                "libreaer-biologic-reminders",
                JSON.stringify([...sent, key]),
              );
            }
          });
        });
    };
    check();
    const timer = window.setInterval(check, 1800000);
    return () => window.clearInterval(timer);
  }, [ready, medicationReminders, medicines]);
  useEffect(() => {
    if (
      !ready ||
      aqi !== null ||
      !("geolocation" in navigator) ||
      !("permissions" in navigator)
    )
      return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (status.state === "granted") connectAir();
      })
      .catch(() => {});
  }, [ready, aqi]);

  const initials =
    patient.name
      .split(/\s+/)
      .map((x) => x[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ME";
  const rescueChoices = medicines.filter(
    (x) => x.category.includes("SABA") || x.category === "ICS–LABA",
  );
  const filtered = INHALERS.filter((x) =>
    `${x.brand} ${x.generic} ${x.category}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const latestAct = [...scores].reverse().find((x) => x.kind === "ACT");
  const latestCat = [...scores].reverse().find((x) => x.kind === "CAT");
  const rescue7 = rescueLogs.filter(
    (x) => Date.now() - new Date(x.createdAt).getTime() < 7 * 86400000,
  ).length;
  const review = getReview(
    patient,
    latestAct?.score,
    latestCat?.score,
    rescue7,
    edVisits,
    hospitalizations,
    intubations,
    exacerbations,
    feeling,
    medicines,
  );
  const patientStatus = getPatientStatus(
    patient,
    latestAct?.score,
    latestCat?.score,
    hospitalizations,
    exacerbations,
    medicines,
  );

  function go(next: Screen) {
    setScreen(next);
    setMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError("");
    const profile = {
      patient,
      profilePhoto,
      feeling,
      feelingLogs,
      pulmonaryRecords,
      medicines,
      scores,
      rescueLogs,
      symptomCheck,
      edVisits,
      hospitalizations,
      intubations,
      exacerbations,
      rinseReminders,
      medicationReminders,
      themeMode,
    };
    if (authUser?.username.startsWith("device_")) {
      localStorage.setItem("libreaer-local-profile", JSON.stringify(profile));
      setEditingProfile(false);
      return;
    }
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile }),
      });
      if (response.status === 401) {
        setEditingProfile(false);
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setProfileError(result.error ?? "Could not save profile.");
        return;
      }
      setEditingProfile(false);
    } catch {
      setProfileError("Could not save profile. Please try again.");
    }
  }
  function recordFeeling(next: Feeling) {
    setFeeling(next);
    setFeelingLogs((logs) => [
      ...logs.filter(
        (log) =>
          new Date(log.createdAt).toDateString() !== new Date().toDateString(),
      ),
      { feeling: next, createdAt: new Date().toISOString() },
    ]);
  }
  function choosePhoto(file?: File) {
    if (!file) return;
    setProfileError("");
    if (file.size > 10000000) {
      setProfileError("Please choose a profile image smaller than 10 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setProfilePhoto(String(reader.result));
    reader.readAsDataURL(file);
  }
  function saveScore(kind: "ACT" | "CAT") {
    const score =
      kind === "ACT"
        ? act.reduce((a, b) => a + b, 0)
        : cat.reduce((a, b) => a + b, 0);
    setScores((x) => [
      ...x,
      { kind, score, createdAt: new Date().toISOString() },
    ]);
  }
  function logRescue(m: AddedInhaler) {
    const now = Date.now();
    const count =
      rescueLogs.filter(
        (x) =>
          x.medicine === m.brand &&
          now - new Date(x.createdAt).getTime() < 86400000,
      ).length + 1;
    setRescueLogs((x) => [
      ...x,
      {
        medicine: m.brand,
        category: m.category,
        createdAt: new Date().toISOString(),
        kind: "rescue",
      },
    ]);
    setRescueModal(false);
    if (rinseReminders && m.category.includes("ICS"))
      setRinseMedicine(m.brand.split(" /")[0]);
    const safety = getRescueSafety(m, count);
    if (safety) setSafetyAlert(safety);
  }
  function logSteroid(e: FormEvent) {
    e.preventDefault();
    const selected = ORAL_STEROIDS.find((item) => item.name === steroidName);
    if (!selected || !steroidDose.trim()) return;
    const medicine: AddedInhaler = {
      brand: selected.name,
      generic: selected.name.toLowerCase(),
      category: "Oral systemic corticosteroid",
      dose: steroidDose.trim(),
      doseTaken: steroidDose.trim(),
      frequency: steroidFrequency,
      diseases: "Prescription oral corticosteroid",
      prn: false,
      reminder: false,
      reminderTime: "08:00",
    };
    setMedicines((list) => [
      ...list.filter((item) => item.brand !== medicine.brand),
      medicine,
    ]);
    setRescueLogs((logs) => [
      ...logs,
      {
        medicine: `${medicine.brand} • ${medicine.dose}`,
        category: medicine.category,
        createdAt: new Date().toISOString(),
        kind: "steroid",
      },
    ]);
    setSteroidModal(false);
    setSteroidDose("");
  }
  function recordMedication(m: AddedInhaler, kind: "scheduled" | "prn") {
    setRescueLogs((x) => [
      ...x,
      {
        medicine: m.brand,
        category: m.category,
        createdAt: new Date().toISOString(),
        kind,
      },
    ]);
    if (rinseReminders && m.category.includes("ICS"))
      setRinseMedicine(m.brand.split(" /")[0]);
    if (kind === "prn") {
      const count =
        rescueLogs.filter(
          (x) =>
            x.medicine === m.brand &&
            x.kind !== "scheduled" &&
            Date.now() - new Date(x.createdAt).getTime() < 86400000,
        ).length + 1;
      const safety = getRescueSafety(m, count);
      if (safety) setSafetyAlert(safety);
    }
  }
  function unrecordMedication(brand: string, index: number) {
    const today = new Date().toDateString(),
      matches = rescueLogs.filter(
        (log) =>
          log.medicine === brand &&
          log.kind === "scheduled" &&
          new Date(log.createdAt).toDateString() === today,
      ),
      target = matches[index];
    if (target)
      setRescueLogs((logs) =>
        logs.filter((log) => log.createdAt !== target.createdAt),
      );
  }
  function logMedication(m: AddedInhaler, kind: "scheduled" | "prn") {
    if (m.category.includes("biologic")) {
      setPendingBiologicDose(m);
      setNextDoseDate(defaultNextDoseDate(m.frequency));
      return;
    }
    recordMedication(m, kind);
  }
  function confirmBiologicDose(e: FormEvent) {
    e.preventDefault();
    if (!pendingBiologicDose) return;
    recordMedication(pendingBiologicDose, "scheduled");
    setMedicines((list) =>
      list.map((m) =>
        m.brand === pendingBiologicDose.brand
          ? { ...m, nextDoseDate, reminder: true }
          : m,
      ),
    );
    setPendingBiologicDose(null);
  }
  function editMedicine(m: Inhaler | AddedInhaler) {
    const biologic = m.category.includes("biologic");
    const frequency =
        biologic && m.frequency.includes("or") ? "Every 4 weeks" : m.frequency,
      last =
        "lastDoseDate" in m && m.lastDoseDate
          ? m.lastDoseDate
          : new Date().toISOString().slice(0, 10);
    setConfiguringMedicine(m);
    setMedicineFrequency(frequency);
    setMedicineDoseTaken(
      "doseTaken" in m ? (m.doseTaken ?? m.dose ?? "") : (m.dose ?? ""),
    );
    setLastDoseDate(last);
    setNextDoseDate(
      "nextDoseDate" in m && m.nextDoseDate
        ? m.nextDoseDate
        : biologic
          ? nextDoseFrom(frequency, last)
          : "",
    );
    setMedicinePrn("prn" in m ? m.prn : m.frequency === "As needed");
    setMedicineReminder("reminder" in m ? m.reminder : false);
    setMedicineReminderTime("reminderTime" in m ? m.reminderTime : "08:00");
    setAddingMedicine(false);
  }
  async function saveMedicine(e: FormEvent) {
    e.preventDefault();
    if (!configuringMedicine) return;
    const biologic = configuringMedicine.category.includes("biologic"),
      reminder = biologic || medicineReminder;
    if (
      reminder &&
      "Notification" in window &&
      Notification.permission === "default"
    )
      await Notification.requestPermission();
    const saved: AddedInhaler = {
      ...configuringMedicine,
      frequency: medicineFrequency,
      doseTaken: biologic ? medicineDoseTaken : undefined,
      lastDoseDate: biologic ? lastDoseDate : undefined,
      nextDoseDate: biologic ? nextDoseDate : undefined,
      prn: biologic ? false : medicinePrn,
      reminder,
      reminderTime: biologic ? "09:00" : medicineReminderTime,
    };
    setMedicines((list) => [
      ...list.filter((m) => m.brand !== saved.brand),
      saved,
    ]);
    setConfiguringMedicine(null);
  }
  function saveCustomMedicine(e: FormEvent) {
    e.preventDefault();
    const brand = customTrade.trim(),
      generic = customGeneric.trim();
    if (!brand || !generic) return;
    const saved: AddedInhaler = {
      brand,
      generic,
      category: customCategory,
      frequency: customFrequency,
      diseases: "User-entered medication",
      prn: customFrequency === "As needed",
      reminder: false,
      reminderTime: "08:00",
    };
    setMedicines((list) => [
      ...list.filter((m) => m.brand.toLowerCase() !== brand.toLowerCase()),
      saved,
    ]);
    setCustomTrade("");
    setCustomGeneric("");
    setCustomCategory("ICS");
    setCustomFrequency("Once daily");
    setCustomMedicineModal(false);
    setAddingMedicine(false);
  }
  async function connectAir() {
    if (!navigator.geolocation) {
      setAqiState("Location is not available in this browser.");
      return;
    }
    setAqiState("Checking your environment…");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          const latitude = p.coords.latitude,
            longitude = p.coords.longitude,
            [airResponse, weatherResponse] = await Promise.all([
              fetch(
                `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&hourly=us_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&forecast_days=3&timezone=auto`,
              ),
              fetch(
                `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m&hourly=temperature_2m&forecast_days=3&temperature_unit=fahrenheit&timezone=auto`,
              ),
            ]),
            air = await airResponse.json(),
            weather = await weatherResponse.json();
          if (
            !airResponse.ok ||
            !weatherResponse.ok ||
            typeof air.current?.us_aqi !== "number" ||
            typeof weather.current?.temperature_2m !== "number"
          )
            throw new Error();
          const pollenValues = [
              air.current.alder_pollen,
              air.current.birch_pollen,
              air.current.grass_pollen,
              air.current.mugwort_pollen,
              air.current.olive_pollen,
              air.current.ragweed_pollen,
            ].filter((value): value is number => typeof value === "number"),
            next48 = (values: unknown[]) =>
              values
                .slice(0, 48)
                .filter((v): v is number => typeof v === "number"),
            aqi48 = next48(air.hourly?.us_aqi ?? []),
            temp48 = next48(weather.hourly?.temperature_2m ?? []),
            pollen48 = [
              "alder_pollen",
              "birch_pollen",
              "grass_pollen",
              "mugwort_pollen",
              "olive_pollen",
              "ragweed_pollen",
            ].flatMap((key) => next48(air.hourly?.[key] ?? [])),
            warnings: ForecastWarning[] = [];
          const maxAqi = aqi48.length ? Math.max(...aqi48) : 0,
            maxPollen = pollen48.length ? Math.max(...pollen48) : 0,
            minTemp = temp48.length ? Math.min(...temp48) : null,
            maxTemp = temp48.length ? Math.max(...temp48) : null;
          if (maxAqi > 100)
            warnings.push({
              label: "Air-quality caution",
              detail: `AQI may reach ${Math.round(maxAqi)} within 48 hours. Consider limiting prolonged outdoor exposure.`,
              level: maxAqi > 150 ? "caution" : "watch",
            });
          if (maxPollen >= 50)
            warnings.push({
              label: "Pollen caution",
              detail:
                "Pollen may be high within 48 hours. Keep prescribed medicines available and follow your action plan.",
              level: maxPollen >= 200 ? "caution" : "watch",
            });
          if (
            (minTemp !== null && minTemp < 32) ||
            (maxTemp !== null && maxTemp > 90)
          )
            warnings.push({
              label: "Temperature caution",
              detail: `Forecast temperatures range from ${Math.round(minTemp ?? 0)}°F to ${Math.round(maxTemp ?? 0)}°F over the next 48 hours.`,
              level: "watch",
            });
          setForecastWarnings(warnings);
          setAqi(Math.round(air.current.us_aqi));
          setTemperature(Math.round(weather.current.temperature_2m));
          setPollen(pollenValues.length ? Math.max(...pollenValues) : null);
          setAqiState(
            "Near your current location • AQI and pollen from Open-Meteo • 48-hour forecast checked",
          );
        } catch {
          setAqiState(
            "Location was found, but environmental readings could not be loaded. Try again.",
          );
        }
      },
      (error) =>
        setAqiState(
          error.code === 1
            ? "Location access is off. Allow location for this site, then tap Connect."
            : "Your location could not be detected. Try again outdoors or check device location settings.",
        ),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 },
    );
  }
  if (!ready) return null;
  if (!authUser) return <AuthGate />;

  return (
    <main className="libre-app">
      <header className="libre-header">
        <button
          className="hamburger"
          onClick={() => setMenu(true)}
          aria-label="Open menu"
        >
          <i />
          <i />
          <i />
        </button>
        <button
          className="header-profile"
          onClick={() => setEditingProfile(true)}
        >
          {profilePhoto ? (
            <img src={profilePhoto} alt="Your profile" />
          ) : (
            initials
          )}
        </button>
        <button
          className="logo-home"
          onClick={() => go("today")}
          aria-label="Go to Today"
        >
          <img src="/libreaer-logo.png" alt="LibreAer lungs and inhaler logo" />
          <strong>LibreAer</strong>
        </button>
      </header>
      <div className="screen-wrap">
        {screen === "today" && (
          <Today
            patient={patient}
            patientStatus={patientStatus}
            feeling={feeling}
            setFeeling={recordFeeling}
            openSymptomCheck={() => setSymptomModal(true)}
            openHardCheck={() => setHardModal(true)}
            medicines={medicines}
            openMedicationCatalog={() => setAddingMedicine(true)}
            logs={rescueLogs}
            logMedication={logMedication}
            unlogMedication={unrecordMedication}
            removeMedicine={(brand) =>
              setMedicines((list) => list.filter((m) => m.brand !== brand))
            }
            editMedicine={editMedicine}
            openMedicine={() => setAddingMedicine(true)}
            temperature={temperature}
            aqi={aqi}
            pollen={pollen}
            forecastWarnings={forecastWarnings}
            aqiState={aqiState}
            connectAir={connectAir}
            pulmonaryRecords={pulmonaryRecords}
            addPulmonaryRecord={(record) =>
              setPulmonaryRecords((records) => [...records, record])
            }
          />
        )}
        {screen === "questionnaires" && (
          <Questionnaires
            diagnosis={patient.diagnosis}
            act={act}
            setAct={setAct}
            cat={cat}
            setCat={setCat}
            scores={scores}
            saveScore={saveScore}
            exacerbations={exacerbations}
            hospitalizations={hospitalizations}
          />
        )}
        {screen === "rescue" && (
          <button
            className="compliance-add-med"
            type="button"
            onClick={() => setAddingMedicine(true)}
          >
            + Add prescribed medication
          </button>
        )}
        {screen === "rescue" && (
          <RescueCalendar
            logs={rescueLogs}
            feelingLogs={feelingLogs}
            todayFeeling={feeling}
            pulmonaryRecords={pulmonaryRecords}
            medicines={medicines}
            openMedicationCatalog={() => setAddingMedicine(true)}
            deleteLog={(createdAt) =>
              setRescueLogs((logs) =>
                logs.filter((log) => log.createdAt !== createdAt),
              )
            }
            setDateFeeling={(date, next) => {
              setFeelingLogs((logs) => [
                ...logs.filter(
                  (log) =>
                    new Date(log.createdAt).toDateString() !==
                    date.toDateString(),
                ),
                {
                  feeling: next,
                  createdAt: new Date(
                    date.getFullYear(),
                    date.getMonth(),
                    date.getDate(),
                    12,
                  ).toISOString(),
                },
              ]);
              if (date.toDateString() === new Date().toDateString())
                setFeeling(next);
            }}
            addDateMedication={(date, m, kind) =>
              setRescueLogs((logs) => [
                ...logs,
                {
                  medicine: m.brand,
                  category: m.category,
                  kind,
                  createdAt: new Date(
                    date.getFullYear(),
                    date.getMonth(),
                    date.getDate(),
                    12,
                    logs.filter(
                      (log) =>
                        new Date(log.createdAt).toDateString() ===
                        date.toDateString(),
                    ).length,
                  ).toISOString(),
                },
              ])
            }
          />
        )}
        {screen === "review" && (
          <ClinicalReview
            review={review}
            patient={patient}
            latestAct={latestAct}
            latestCat={latestCat}
            rescue7={rescue7}
            edVisits={edVisits}
            setEdVisits={setEdVisits}
            hospitalizations={hospitalizations}
            setHospitalizations={setHospitalizations}
            intubations={intubations}
            setIntubations={setIntubations}
            exacerbations={exacerbations}
            setExacerbations={setExacerbations}
          />
        )}
        {screen === "preferences" && (
          <>
            <Preferences
              rinseReminders={rinseReminders}
              setRinseReminders={setRinseReminders}
              medicationReminders={medicationReminders}
              setMedicationReminders={setMedicationReminders}
              dailyCheckInReminders={dailyCheckInReminders}
              setDailyCheckInReminders={setDailyCheckInReminders}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
            />
            <PushReminderSetup />
          </>
        )}
      </div>

      <div className="quick-medication-actions">
        <button className="steroid-fab" onClick={() => setSteroidModal(true)}>
          <span aria-hidden="true">💊</span>Steroid
        </button>
        <button className="rescue-fab" onClick={() => setRescueModal(true)}>
          <span>+</span>Rescue inhaler
        </button>
      </div>
      {menu && (
        <>
          <button
            className="drawer-scrim"
            onClick={() => setMenu(false)}
            aria-label="Close menu"
          />
          <nav className="drawer" aria-label="LibreAer menu">
            <div className="drawer-brand">
              <img src="/libreaer-logo.png" alt="" />
              <strong>LibreAer</strong>
              <button onClick={() => setMenu(false)}>×</button>
            </div>
            <button onClick={() => go("today")}>
              ⌂ <span>Today</span>
            </button>
            <button onClick={() => go("questionnaires")}>
              ✓{" "}
              <span>
                Questionnaires{" "}
                <small>
                  {patient.diagnosis === "Asthma"
                    ? "ACT"
                    : patient.diagnosis === "COPD"
                      ? "CAT"
                      : "Diagnosis matched"}
                </small>
              </span>
            </button>
            <button onClick={() => go("rescue")}>
              <span aria-hidden="true">🗓</span> <span>Compliance chart</span>
            </button>
            <button onClick={() => go("review")}>
              ♡ <span>Clinical review</span>
            </button>
            <button onClick={() => go("preferences")}>
              <span aria-hidden="true">⚙</span> <span>Preferences</span>
            </button>
            <button
              onClick={() => {
                setEditingProfile(true);
                setMenu(false);
              }}
            >
              <span aria-hidden="true">👤</span> <span>Profile</span>
            </button>
            {!authUser.username.startsWith("device_") && (
              <button
                onClick={async () => {
                  await fetch("/api/auth", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ action: "logout" }),
                  });
                  window.location.reload();
                }}
              >
                <span aria-hidden="true">↪</span> <span>Sign out</span>
              </button>
            )}
            <label className="language-picker">
              <span>Language</span>
              <select
                data-no-translate
                value={language}
                onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              >
                {LANGUAGE_OPTIONS.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p>
              For severe breathing trouble, follow your action plan and call
              emergency services.
            </p>
          </nav>
        </>
      )}

      {editingProfile && (
        <Modal
          title={patient.name ? "Edit profile" : "Welcome to LibreAer"}
          close={patient.name ? () => setEditingProfile(false) : undefined}
        >
          <form className="profile-form" onSubmit={saveProfile}>
            <div className="photo-picker">
              {profilePhoto ? (
                <img src={profilePhoto} alt="Profile preview" />
              ) : (
                <span>{initials}</span>
              )}
              <label>
                Choose profile picture
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => choosePhoto(e.target.files?.[0])}
                />
              </label>
              {profilePhoto && (
                <button type="button" onClick={() => setProfilePhoto("")}>
                  Remove
                </button>
              )}
            </div>
            {!authUser.username.startsWith("device_") && (
              <label>
                Username
                <input readOnly value={authUser.username} />
                <span className="field-help">
                  Your account username is fixed and unique.
                </span>
              </label>
            )}
            <label>
              Name
              <input
                required
                value={patient.name}
                onChange={(e) =>
                  setPatient((p) => ({ ...p, name: e.target.value }))
                }
              />
            </label>
            <div className="form-row">
              <label>
                Gender
                <select
                  required
                  value={patient.gender}
                  onChange={(e) =>
                    setPatient((p) => ({ ...p, gender: e.target.value }))
                  }
                >
                  <option value="">Select</option>
                  <option>Female</option>
                  <option>Male</option>
                  <option>Nonbinary</option>
                  <option>Prefer not to say</option>
                </select>
              </label>
              <label>
                Age
                <input
                  required
                  type="number"
                  min="1"
                  max="120"
                  value={patient.age}
                  onChange={(e) =>
                    setPatient((p) => ({ ...p, age: e.target.value }))
                  }
                />
              </label>
            </div>
            <fieldset className="profile-options">
              <legend>Diagnosis</legend>
              {["Asthma", "COPD", "Asthma and COPD", "Being evaluated"].map(
                (x) => (
                  <button
                    type="button"
                    className={patient.diagnosis === x ? "selected" : ""}
                    onClick={() => setPatient((p) => ({ ...p, diagnosis: x }))}
                    key={x}
                  >
                    {x}
                  </button>
                ),
              )}
            </fieldset>
            <fieldset className="profile-options">
              <legend>Smoking history</legend>
              {[
                "Never smoked",
                "Former smoker",
                "Current smoker",
                "Secondhand smoke exposure",
              ].map((x) => (
                <button
                  type="button"
                  className={patient.smoking === x ? "selected" : ""}
                  onClick={() => setPatient((p) => ({ ...p, smoking: x }))}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </fieldset>
            {!authUser.username.startsWith("device_") && (
              <EmailSettings email={authUser.email} />
            )}
            <label>
              Serum eosinophils (cells/µL)
              <input
                type="number"
                min="0"
                step="1"
                placeholder="Optional"
                value={patient.eosinophils ?? ""}
                onChange={(e) =>
                  setPatient((p) => ({ ...p, eosinophils: e.target.value }))
                }
              />
              <span className="field-help">
                Enter the absolute eosinophil count from your lab report, if
                available.
              </span>
            </label>
            {!authUser.username.startsWith("device_") && <PasswordSettings />}
            {profileError && (
              <p className="profile-error" role="alert">
                {profileError}
              </p>
            )}
            <button className="primary-button">Save profile</button>
          </form>
        </Modal>
      )}
      {addingMedicine && (
        <Modal title="Add a medication" close={() => setAddingMedicine(false)}>
          <div className="catalog-toolbar">
            <input
              className="catalog-search"
              placeholder="Search brand, generic or class"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setCustomMedicineModal(true)}
              aria-label="Add a custom medication"
            >
              +
            </button>
          </div>
          <div className="catalog">
            {filtered.map((m) => (
              <button key={m.brand} onClick={() => editMedicine(m)}>
                <span>
                  <strong>{m.brand}</strong>
                  <small>
                    {m.generic}
                    {m.dose ? ` • ${m.dose}` : ""} • Schedule: {m.frequency}
                  </small>
                </span>
                <span className="class-pill">{m.category}</span>
                <i>+</i>
              </button>
            ))}
          </div>
          <p className="form-note">
            Azithromycin prevention is off-label and time-limited in GOLD
            guidance. Always use the exact prescription and monitoring plan from
            your clinician.
          </p>
        </Modal>
      )}
      {customMedicineModal && (
        <Modal
          title="Add a custom medication"
          close={() => setCustomMedicineModal(false)}
        >
          <form
            className="profile-form custom-medicine-form"
            onSubmit={saveCustomMedicine}
          >
            <p className="modal-copy">
              Enter the medication exactly as shown on the prescription label.
            </p>
            <label>
              Trade name
              <input
                required
                maxLength={80}
                value={customTrade}
                onChange={(event) => setCustomTrade(event.target.value)}
                placeholder="Brand or trade name"
              />
            </label>
            <label>
              Generic name
              <input
                required
                maxLength={120}
                value={customGeneric}
                onChange={(event) => setCustomGeneric(event.target.value)}
                placeholder="Generic medication name"
              />
            </label>
            <label>
              Category
              <select
                required
                value={customCategory}
                onChange={(event) => setCustomCategory(event.target.value)}
              >
                {Array.from(
                  new Set([
                    ...INHALERS.map((m) => m.category),
                    "ICS",
                    "ICS–LABA",
                    "ICS–LAMA–LABA",
                    "LABA",
                    "LAMA",
                    "LABA–LAMA",
                    "SABA",
                    "SAMA",
                    "Leukotriene modifier",
                    "PDE-4 inhibitor",
                    "Macrolide",
                    "Biologic",
                    "Other",
                  ]),
                ).map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>
            <label>
              Frequency
              <select
                required
                value={customFrequency}
                onChange={(event) => setCustomFrequency(event.target.value)}
              >
                {[
                  "Once daily",
                  "Twice daily",
                  "3 times daily",
                  "4 times daily",
                  "Every other day",
                  "Once weekly",
                  "As needed",
                  "Every 2 weeks",
                  "Every 4 weeks",
                  "Every 8 weeks",
                ].map((frequency) => (
                  <option key={frequency}>{frequency}</option>
                ))}
              </select>
            </label>
            <p className="form-note">
              Custom entries are user-entered. Confirm the name, category, and
              schedule against the prescription or with a pharmacist.
            </p>
            <button className="primary-button">Save custom medication</button>
          </form>
        </Modal>
      )}
      {configuringMedicine && (
        <Modal
          title={
            medicines.some((m) => m.brand === configuringMedicine.brand)
              ? "Edit medication"
              : "Set medication schedule"
          }
          close={() => setConfiguringMedicine(null)}
        >
          <form
            className="profile-form medicine-editor"
            onSubmit={saveMedicine}
          >
            <div className="medicine-name">
              <strong>{configuringMedicine.brand}</strong>
              <small>
                {configuringMedicine.generic} • {configuringMedicine.category}
              </small>
            </div>
            {configuringMedicine.category.includes("biologic") ? (
              <>
                <label>
                  Dose taken
                  <input
                    required
                    placeholder="For example, 100 mg"
                    value={medicineDoseTaken}
                    onChange={(e) => setMedicineDoseTaken(e.target.value)}
                  />
                </label>
                <label>
                  Last dose
                  <input
                    required
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={lastDoseDate}
                    onChange={(e) => {
                      setLastDoseDate(e.target.value);
                      setNextDoseDate(
                        nextDoseFrom(medicineFrequency, e.target.value),
                      );
                    }}
                  />
                </label>
                <label>
                  Frequency
                  <select
                    value={medicineFrequency}
                    onChange={(e) => {
                      setMedicineFrequency(e.target.value);
                      setNextDoseDate(
                        nextDoseFrom(e.target.value, lastDoseDate),
                      );
                    }}
                  >
                    {["Every 2 weeks", "Every 4 weeks", "Every 8 weeks"].map(
                      (option) => (
                        <option key={option}>{option}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Next dose date
                  <input
                    required
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={nextDoseDate}
                    onChange={(e) => setNextDoseDate(e.target.value)}
                  />
                  <span className="field-help">
                    Calculated from the last dose and selected frequency. You
                    can change this date to match your prescription.
                  </span>
                </label>
                <div className="account-security">
                  <strong>Automatic reminders</strong>
                  <p>
                    Reminders will be scheduled 48 hours and 24 hours before
                    this date and will say: “Please carry your EpiPen with you.”
                    Browser notifications must be allowed.
                  </p>
                </div>
              </>
            ) : (
              <>
                <label>
                  Frequency
                  <select
                    value={medicineFrequency}
                    onChange={(e) => setMedicineFrequency(e.target.value)}
                  >
                    {Array.from(
                      new Set([
                        configuringMedicine.frequency,
                        "Once daily",
                        "Twice daily",
                        "3 times daily",
                        "4 times daily",
                        "As needed",
                      ]),
                    ).map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={medicinePrn}
                    onChange={(e) => setMedicinePrn(e.target.checked)}
                  />
                  <span>Also allow PRN (as-needed) doses</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={medicineReminder}
                    onChange={(e) => setMedicineReminder(e.target.checked)}
                  />
                  <span>Remind me when this medication is due</span>
                </label>
                {medicineReminder && (
                  <label>
                    Reminder time
                    <input
                      type="time"
                      value={medicineReminderTime}
                      onChange={(e) => setMedicineReminderTime(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            <p className="form-note">
              Biologic dosing may depend on age, weight, indication, treatment
              phase, IgE, and clinician instructions. Use the exact dose and
              schedule prescribed to you.
            </p>
            <button className="primary-button">Save medication</button>
          </form>
        </Modal>
      )}
      {pendingBiologicDose && (
        <Modal
          title={`Record ${pendingBiologicDose.brand} dose`}
          close={() => setPendingBiologicDose(null)}
        >
          <form className="profile-form" onSubmit={confirmBiologicDose}>
            <p className="modal-copy">When is your next dose due?</p>
            <label>
              Next dose date
              <input
                required
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={nextDoseDate}
                onChange={(e) => setNextDoseDate(e.target.value)}
              />
            </label>
            <p className="account-security">
              LibreAer will remind you 48 hours and 24 hours before the dose:
              “Please carry your EpiPen with you.” Browser notifications must be
              allowed.
            </p>
            <button className="primary-button">
              Record dose and set reminders
            </button>
          </form>
        </Modal>
      )}
      {rescueModal && (
        <Modal title="Record rescue use" close={() => setRescueModal(false)}>
          {rescueChoices.length ? (
            <>
              <p className="modal-copy">
                Which prescribed inhaler did you use just now?
              </p>
              <div className="rescue-options">
                {rescueChoices.map((m) => (
                  <button key={m.brand} onClick={() => logRescue(m)}>
                    <strong>{m.brand}</strong>
                    <small>
                      {m.generic} • {m.category}
                    </small>
                  </button>
                ))}
              </div>
              <p className="form-note">
                Only select an ICS–LABA if your clinician specifically
                prescribed that product for symptom relief.
              </p>
            </>
          ) : (
            <>
              <p className="modal-copy">
                No potential rescue inhaler is saved. Add the inhaler prescribed
                for quick relief first.
              </p>
              <button
                className="primary-button"
                onClick={() => {
                  setRescueModal(false);
                  setAddingMedicine(true);
                }}
              >
                Add inhaler
              </button>
            </>
          )}
        </Modal>
      )}
      {steroidModal && (
        <Modal
          title="Record an oral steroid"
          close={() => setSteroidModal(false)}
        >
          <form className="profile-form steroid-form" onSubmit={logSteroid}>
            <p className="modal-copy">
              Record only the oral corticosteroid and schedule prescribed by
              your clinician.
            </p>
            <label>
              Medication
              <select
                value={steroidName}
                onChange={(event) => setSteroidName(event.target.value)}
              >
                {ORAL_STEROIDS.map((item) => (
                  <option key={item.name}>{item.name}</option>
                ))}
              </select>
            </label>
            <p className="steroid-form-detail">
              {
                ORAL_STEROIDS.find((item) => item.name === steroidName)?.forms
              }
            </p>
            <label>
              Prescribed dose
              <input
                required
                value={steroidDose}
                onChange={(event) => setSteroidDose(event.target.value)}
                placeholder="Example: 40 mg or 10 mL"
              />
            </label>
            <label>
              Frequency
              <select
                value={steroidFrequency}
                onChange={(event) => setSteroidFrequency(event.target.value)}
              >
                {[
                  "Once daily",
                  "Twice daily",
                  "3 times daily",
                  "4 times daily",
                  "Taper / as directed",
                  "Other prescribed schedule",
                ].map((frequency) => (
                  <option key={frequency}>{frequency}</option>
                ))}
              </select>
            </label>
            <p className="account-security steroid-safety">
              Oral steroids can cause important side effects and should not be
              started, stopped, or tapered without prescriber instructions.
            </p>
            <button className="primary-button">Record steroid dose</button>
          </form>
        </Modal>
      )}
      {symptomModal && (
        <Modal title="Tell us about today" close={() => setSymptomModal(false)}>
          <p className="modal-copy">
            Select every statement that applies today.
          </p>
          <div className="symptom-check">
            {[
              [
                "moreBreathless",
                "Are coughing, wheezing, or short of breath more than usual?",
              ],
              ["nightWaking", "Do symptoms wake you up at night?"],
              [
                "moreInhaler",
                "Are you using your inhaler more often than usual—most days of the week?",
              ],
              [
                "limitedActivities",
                "Do your symptoms limit your normal activities?",
              ],
            ].map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={symptomCheck[key as keyof SymptomCheck]}
                  onChange={(e) =>
                    setSymptomCheck({
                      ...symptomCheck,
                      [key]: e.target.checked,
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            className="primary-button"
            onClick={() => {
              setSymptomModal(false);
              setPlanModal("some");
            }}
          >
            Save and view plan
          </button>
        </Modal>
      )}
      {hardModal && (
        <Modal title="Check for an emergency" close={() => setHardModal(false)}>
          <div className="emergency-banner">
            If you are struggling to breathe right now, call 911 immediately.
          </div>
          <div className="symptom-check">
            {[
              [
                "veryBreathless",
                "Are you very short of breath and unable to do normal activities?",
              ],
              [
                "shortRelief",
                "Is your inhaler not helping, or does relief last less than 3 hours?",
              ],
              ["cannotSpeak", "Can you not speak in full sentences?"],
              ["blueGray", "Do your lips or fingernails look blue or gray?"],
            ].map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={hardCheck[key as keyof HardCheck]}
                  onChange={(e) =>
                    setHardCheck({ ...hardCheck, [key]: e.target.checked })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            className="danger-button"
            onClick={() => {
              setHardModal(false);
              setPlanModal("hard");
            }}
          >
            View urgent plan
          </button>
        </Modal>
      )}
      {planModal && (
        <ActionPlan
          kind={planModal}
          medicines={medicines}
          emergency={Object.values(hardCheck).some(Boolean)}
          close={() => setPlanModal(null)}
        />
      )}
      {safetyAlert && (
        <Modal title="Rescue-use alert" close={() => setSafetyAlert("")}>
          <div className="safety-alert">
            <strong>Check your breathing plan now</strong>
            <p>{safetyAlert}</p>
            <p>
              If the inhaler is not relieving symptoms, breathing is worsening,
              or you have severe trouble breathing, follow your emergency action
              plan and seek urgent medical help.
            </p>
          </div>
          <button className="primary-button" onClick={() => setSafetyAlert("")}>
            I understand
          </button>
        </Modal>
      )}
      {rinseMedicine && (
        <Modal title="Quick reminder" close={() => setRinseMedicine("")}>
          <div className="rinse-reminder">
            <span>💧</span>
            <h3>Rinse your mouth after {rinseMedicine}</h3>
            <p>
              Rinse with water and spit it out after using an inhaled
              corticosteroid. This can help reduce oral thrush and hoarseness.
            </p>
            <button
              className="primary-button"
              onClick={() => setRinseMedicine("")}
            >
              Done
            </button>
            <button
              className="text-button"
              onClick={() => {
                setRinseReminders(false);
                setRinseMedicine("");
              }}
            >
              Don&apos;t show this reminder again
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function AuthGate() {
  const [mode, setMode] = useState<"login" | "signup">("login"),
    [identifier, setIdentifier] = useState(""),
    [username, setUsername] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [showPassword, setShowPassword] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (mode === "signup" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            mode === "signup"
              ? { action: "signup", username, email, password }
              : { action: "login", identifier, password },
          ),
        }),
        result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to continue.");
        return;
      }
      window.location.reload();
    } catch {
      setError("Unable to connect. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand">
          <img src="/libreaer-logo.png" alt="LibreAer logo" />
          <strong>LibreAer</strong>
          <p>Your asthma and COPD companion</p>
        </div>
        <div className="auth-tabs">
          <button
            className={mode === "login" ? "selected" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Log in
          </button>
          <button
            className={mode === "signup" ? "selected" : ""}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Create account
          </button>
        </div>
        <form onSubmit={submit}>
          {mode === "signup" ? (
            <>
              <label>
                Username
                <input
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_]+"
                  autoCapitalize="none"
                  autoComplete="username"
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value.toLowerCase())
                  }
                />
              </label>
              <label>
                Email
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            </>
          ) : (
            <label>
              Username or email
              <input
                required
                autoCapitalize="none"
                autoComplete="username"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
              />
            </label>
          )}
          <label>
            Password
            <input
              required
              type={showPassword ? "text" : "password"}
              minLength={10}
              maxLength={128}
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {mode === "signup" && (
            <label>
              Confirm password
              <input
                required
                type={showPassword ? "text" : "password"}
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
          )}
          <label className="show-password">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(event) => setShowPassword(event.target.checked)}
            />
            <span>Show password</span>
          </label>
          {error && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary-button" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "signup"
                ? "Create LibreAer account"
                : "Log in"}
          </button>
        </form>
        <small>
          Your password is securely protected. LibreAer keeps you signed in on
          this device until you choose Sign out.
        </small>
      </section>
    </main>
  );
}

function PasswordSettings() {
  const [current, setCurrent] = useState(""),
    [next, setNext] = useState(""),
    [confirm, setConfirm] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    if (next !== confirm) {
      setMessage("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ currentPassword: current, newPassword: next }),
        }),
        result = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Password could not be saved.");
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage("Password saved securely.");
    } catch {
      setMessage("Password could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="password-settings">
      <div>
        <strong>Password & account security</strong>
        <p>
          Change your LibreAer password by entering the current password first.
        </p>
      </div>
      <form onSubmit={save}>
        <label>
          Current password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </label>
        <label>
          New password
          <input
            required
            type="password"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        </label>
        <label>
          Confirm new password
          <input
            required
            type="password"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </label>
        {message && (
          <p
            className={
              message.includes("securely")
                ? "password-success"
                : "profile-error"
            }
            role="status"
          >
            {message}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </button>
      </form>
    </div>
  );
}

function EmailSettings({ email: currentEmail }: { email: string }) {
  const [email, setEmail] = useState(currentEmail),
    [password, setPassword] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const save = async () => {
    setMessage("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setMessage("Enter your new email address.");
      return;
    }
    if (!password) {
      setMessage("Enter your current password to update your email.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: normalizedEmail,
            currentPassword: password,
          }),
        }),
        result = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
      if (!response.ok) {
        setMessage(result?.error ?? "Email could not be updated.");
        return;
      }
      setMessage("Email updated securely.");
      window.setTimeout(() => window.location.reload(), 500);
    } catch {
      setMessage("Email could not be updated. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="password-settings">
      <div>
        <strong>Email address</strong>
        <p>
          Change the email used to sign in. Your current password is required.
        </p>
      </div>
      <label>
        New email
        <input
          required
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label>
        Current password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {message && (
        <p
          className={
            message.includes("securely") ? "password-success" : "profile-error"
          }
          role="status"
        >
          {message}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={busy}
      >
        {busy ? "Updating…" : "Update email"}
      </button>
    </div>
  );
}

function PushReminderSetup() {
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const enable = async () => {
    setBusy(true);
    setStatus("");
    try {
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      )
        throw new Error("This browser does not support background reminders.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted")
        throw new Error("Notification permission was not allowed.");
      const registration = await navigator.serviceWorker.register("/sw.js"),
        keyResponse = await fetch("/api/push"),
        { publicKey } = await keyResponse.json();
      if (!keyResponse.ok || !publicKey)
        throw new Error("Background reminders are unavailable.");
      const bytes = Uint8Array.from(
        atob(
          publicKey
            .replace(/-/g, "+")
            .replace(/_/g, "/")
            .padEnd(Math.ceil(publicKey.length / 4) * 4, "="),
        ),
        (character) => character.charCodeAt(0),
      );
      const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytes,
        }),
        response = await fetch("/api/push", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...subscription.toJSON(),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });
      if (!response.ok) throw new Error("The reminder could not be saved.");
      setStatus("Background medication and daily check-in reminders are enabled on this device.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Could not enable background reminders.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="push-setup">
      <strong>Background reminders</strong>
      <p>
        Receive the daily 8:00 AM check-in and medication alerts even when
        LibreAer is closed or your phone is locked. ICS reminders include
        instructions to rinse your mouth and spit after use.
      </p>
      <button onClick={enable} disabled={busy}>
        {busy ? "Enabling…" : "Enable on this device"}
      </button>
      {status && <small role="status">{status}</small>}
    </section>
  );
}

function Preferences({
  rinseReminders,
  setRinseReminders,
  medicationReminders,
  setMedicationReminders,
  dailyCheckInReminders,
  setDailyCheckInReminders,
  themeMode,
  setThemeMode,
}: {
  rinseReminders: boolean;
  setRinseReminders: (value: boolean) => void;
  medicationReminders: boolean;
  setMedicationReminders: (value: boolean) => void;
  dailyCheckInReminders: boolean;
  setDailyCheckInReminders: (value: boolean) => void;
  themeMode: ThemeMode;
  setThemeMode: (value: ThemeMode) => void;
}) {
  return (
    <section className="subscreen preferences-screen">
      <p className="section-kicker">APP SETTINGS</p>
      <h1>Preferences</h1>
      <p className="section-intro">
        Choose the display and supportive reminders that work best for you.
      </p>
      <div className="appearance-panel">
        <div>
          <span className="preference-icon">◐</span>
          <div>
            <strong>Appearance</strong>
            <p>
              Automatic uses Day mode from 6:00 AM and Night mode from 8:00 PM.
            </p>
          </div>
        </div>
        <div className="theme-options">
          {(
            [
              ["day", "☀", "Day"],
              ["night", "☾", "Night"],
              ["auto", "◐", "Automatic"],
            ] as [ThemeMode, string, string][]
          ).map(([mode, icon, label]) => (
            <button
              className={themeMode === mode ? "selected" : ""}
              aria-pressed={themeMode === mode}
              onClick={() => setThemeMode(mode)}
              key={mode}
            >
              <span>{icon}</span>
              <strong>{label}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="preference-panel">
        <div>
          <span className="preference-icon">💧</span>
          <div>
            <strong>Mouth-rinse reminders</strong>
            <p>
              Show a quick reminder after an ICS-containing medication is marked
              as taken.
            </p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={rinseReminders}
              onChange={(e) => setRinseReminders(e.target.checked)}
            />
            <span />
          </label>
        </div>
        <div>
          <span className="preference-icon">🔔</span>
          <div>
            <strong>Medication reminders</strong>
            <p>
              Allow scheduled medication and biologic due-date notifications.
            </p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={medicationReminders}
              onChange={(e) => setMedicationReminders(e.target.checked)}
            />
            <span />
          </label>
        </div>
        <div>
          <span className="preference-icon">☀</span>
          <div>
            <strong>Daily check-in reminder</strong>
            <p>
              At 8:00 AM, ask “How are you doing today? It’s time to check in.”
            </p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={dailyCheckInReminders}
              onChange={(e) => setDailyCheckInReminders(e.target.checked)}
            />
            <span />
          </label>
        </div>
      </div>
      <p className="preference-note">
        Turning reminders off does not remove medications, doses, or compliance
        history. You can turn them back on at any time.
      </p>
    </section>
  );
}

function Today({
  patient,
  patientStatus,
  feeling,
  setFeeling,
  openSymptomCheck,
  openHardCheck,
  medicines,
  openMedicationCatalog,
  logs,
  logMedication,
  unlogMedication,
  removeMedicine,
  editMedicine,
  openMedicine,
  temperature,
  aqi,
  pollen,
  forecastWarnings,
  aqiState,
  connectAir,
  pulmonaryRecords,
  addPulmonaryRecord,
}: {
  patient: Patient;
  patientStatus: string;
  feeling: Feeling;
  setFeeling: (x: Feeling) => void;
  openSymptomCheck: () => void;
  openHardCheck: () => void;
  medicines: AddedInhaler[];
  openMedicationCatalog: () => void;
  logs: RescueRecord[];
  logMedication: (m: AddedInhaler, kind: "scheduled" | "prn") => void;
  unlogMedication: (brand: string, index: number) => void;
  removeMedicine: (brand: string) => void;
  editMedicine: (m: AddedInhaler) => void;
  openMedicine: () => void;
  temperature: number | null;
  aqi: number | null;
  pollen: number | null;
  forecastWarnings: ForecastWarning[];
  aqiState: string;
  connectAir: () => void;
  pulmonaryRecords: PulmonaryRecord[];
  addPulmonaryRecord: (record: PulmonaryRecord) => void;
}) {
  const today = new Date().toDateString();
  const takenToday = (brand: string) =>
    logs.filter(
      (log) =>
        log.medicine === brand &&
        log.kind !== "prn" &&
        new Date(log.createdAt).toDateString() === today,
    ).length;
  const [fev1, setFev1] = useState("");
  const [fev1Date, setFev1Date] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [pefr, setPefr] = useState("");
  const [pefrDate, setPefrDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const saveLung = (
    event: FormEvent,
    kind: "FEV1" | "PEFR",
    value: string,
    date: string,
    clear: () => void,
  ) => {
    event.preventDefault();
    const parsed = Number(value);
    if (!parsed || !date) return;
    addPulmonaryRecord({ kind, value: parsed, date });
    clear();
  };
  return (
    <>
      <div className="welcome">
        <p>WELCOME BACK</p>
        <h1>{patient.name.split(" ")[0] || "Your day"}</h1>
        <span>{patientStatus}</span>
      </div>
      <section className={`mobile-hero hero-${feeling}`}>
        <span>{FACES[feeling]}</span>
        <div>
          <small>TODAY&apos;S CHECK-IN</small>
          <h2>
            {feeling === "good"
              ? "Breathing feels good"
              : feeling === "some"
                ? "Some symptoms today"
                : "Breathing feels difficult"}
          </h2>
          <p>
            {feeling === "hard"
              ? "Follow your prescribed action plan."
              : "Tap a face below if this changes."}
          </p>
        </div>
      </section>
      <div className="mobile-grid">
        <section className={`m-card breathing-card breathing-${feeling}`}>
          <h3>How are you breathing today?</h3>
          <div className="mobile-faces">
            {(["good", "some", "hard"] as Feeling[]).map((k) => (
              <button
                key={k}
                className={feeling === k ? `active active-${k}` : ""}
                onClick={() => {
                  setFeeling(k);
                  if (k === "some") openSymptomCheck();
                  if (k === "hard") openHardCheck();
                }}
              >
                <span>{FACES[k]}</span>
                <small>
                  {k === "good"
                    ? "Good"
                    : k === "some"
                      ? "Some symptoms"
                      : "Hard"}
                </small>
              </button>
            ))}
          </div>
        </section>
        <section className="m-card daily-inhalers">
          <div className="m-title">
            <div>
              <h3>Today&apos;s medications</h3>
              <small>Tap each dose when taken</small>
            </div>
            <button onClick={openMedicine}>+ Add</button>
          </div>
          {medicines.length ? (
            medicines.map((m) => {
              const scheduled = dailyDoseCount(m.frequency),
                taken = takenToday(m.brand),
                nonDaily = scheduled === 0 && m.frequency !== "As needed";
              return (
                <article className="daily-inhaler" key={m.brand}>
                  <div className="inhaler-heading">
                    <div>
                      <strong>{m.brand.split(" /")[0]}</strong>
                      <small>
                        {m.frequency}
                        {m.prn && m.frequency !== "As needed"
                          ? " + PRN"
                          : m.prn
                            ? " • PRN"
                            : ""}
                        {m.reminder
                          ? ` • reminder ${formatTime(m.reminderTime)}`
                          : ""}
                      </small>
                    </div>
                    <button
                      onClick={() => editMedicine(m)}
                      aria-label={`Edit ${m.brand}`}
                    >
                      Edit
                    </button>
                    <button
                      className="delete-med"
                      onClick={() => removeMedicine(m.brand)}
                      aria-label={`Delete ${m.brand}`}
                    >
                      Delete
                    </button>
                  </div>
                  <div className="dose-tabs">
                    {Array.from({ length: scheduled }, (_, i) => (
                      <button
                        className={taken > i ? "taken" : ""}
                        aria-pressed={taken > i}
                        onClick={() =>
                          taken > i
                            ? unlogMedication(m.brand, i)
                            : logMedication(m, "scheduled")
                        }
                        key={i}
                      >
                        {taken > i ? "✓ Taken" : `Dose ${i + 1}`}
                      </button>
                    ))}
                    {nonDaily && (
                      <button
                        className={taken > 0 ? "taken" : ""}
                        aria-pressed={taken > 0}
                        onClick={() =>
                          taken > 0
                            ? unlogMedication(m.brand, 0)
                            : logMedication(m, "scheduled")
                        }
                      >
                        {taken > 0 ? "✓ Recorded" : "Record dose"}
                      </button>
                    )}
                    {m.prn && (
                      <button
                        className="prn-dose"
                        onClick={() => logMedication(m, "prn")}
                      >
                        + PRN taken
                      </button>
                    )}
                  </div>
                  {m.reminder && (
                    <p className="due-note">
                      Next reminder: {formatTime(m.reminderTime)}
                    </p>
                  )}
                </article>
              );
            })
          ) : (
            <button className="empty-tile" onClick={openMedicine}>
              Add prescribed medications
            </button>
          )}
        </section>
        <section className="m-card aqi-mobile environment-watch">
          <div className="m-title">
            <h3>Environment watch</h3>
            <button onClick={connectAir}>
              {aqi === null ? "Connect" : "Refresh"}
            </button>
          </div>
          {aqi === null ? (
            <p>{aqiState}</p>
          ) : (
            <>
              <div className="environment-grid">
                <EnvironmentGauge
                  label="Temperature"
                  value={temperature === null ? "—" : `${temperature}°F`}
                  detail="Current"
                  percent={
                    temperature === null
                      ? 0
                      : Math.max(0, Math.min(100, (temperature - 20) / 0.9))
                  }
                />
                <EnvironmentGauge
                  label="Local AQI"
                  value={String(aqi)}
                  detail={
                    aqi <= 50
                      ? "Good"
                      : aqi <= 100
                        ? "Moderate"
                        : aqi <= 150
                          ? "Sensitive"
                          : "Unhealthy"
                  }
                  percent={Math.min(100, aqi / 2)}
                />
                <EnvironmentGauge
                  label="Pollen index"
                  value={
                    pollen === null
                      ? "—"
                      : pollen < 10
                        ? "Low"
                        : pollen < 50
                          ? "Moderate"
                          : pollen < 200
                            ? "High"
                            : "Very high"
                  }
                  detail={
                    pollen === null
                      ? "Unavailable"
                      : `${Math.round(pollen)} grains/m³`
                  }
                  percent={pollen === null ? 0 : Math.min(100, pollen / 2)}
                />
              </div>
              <p className="environment-source">
                Near your current location • 48-hour forecast checked
              </p>
              {forecastWarnings.length ? (
                <div className="forecast-warnings">
                  {forecastWarnings.map((item) => (
                    <p className={item.level} key={item.label}>
                      <strong>{item.label}</strong>
                      {item.detail}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="environment-caution">
                  No elevated AQI, pollen, or temperature warning was found in
                  the next 48 hours. Conditions can still change quickly.
                </p>
              )}
            </>
          )}
        </section>
        <section className="m-card action-mobile">
          <h3>Action plan</h3>
          <div>
            <span className="green-dot" />
            Doing well
          </div>
          <div>
            <span className="yellow-dot" />
            Getting worse
          </div>
          <div>
            <span className="red-dot" />
            Medical alert
          </div>
        </section>
        <section className="m-card lung-function-card">
          <div className="m-title">
            <div>
              <h3>Lung function</h3>
              <small>Dated personal readings</small>
            </div>
          </div>
          <div className="lung-entry-grid">
            <form
              onSubmit={(event) =>
                saveLung(event, "FEV1", fev1, fev1Date, () => setFev1(""))
              }
            >
              <strong>FEV₁</strong>
              <label>
                Liters
                <input
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.01"
                  required
                  value={fev1}
                  onChange={(event) => setFev1(event.target.value)}
                />
              </label>
              <label>
                Date
                <input
                  type="date"
                  required
                  value={fev1Date}
                  onChange={(event) => setFev1Date(event.target.value)}
                />
              </label>
              <button>Log FEV₁</button>
            </form>
            <form
              onSubmit={(event) =>
                saveLung(event, "PEFR", pefr, pefrDate, () => setPefr(""))
              }
            >
              <strong>PEFR</strong>
              <label>
                L/min
                <input
                  type="number"
                  min="20"
                  max="1000"
                  step="1"
                  required
                  value={pefr}
                  onChange={(event) => setPefr(event.target.value)}
                />
              </label>
              <label>
                Date
                <input
                  type="date"
                  required
                  value={pefrDate}
                  onChange={(event) => setPefrDate(event.target.value)}
                />
              </label>
              <button>Log PEFR</button>
            </form>
          </div>
          <p>
            {pulmonaryRecords.length
              ? `${pulmonaryRecords.length} reading${pulmonaryRecords.length === 1 ? "" : "s"} saved. PEFR trends appear in Monthly Summary.`
              : "No readings saved yet."}
          </p>
        </section>
      </div>
    </>
  );
}

function EnvironmentGauge({
  label,
  value,
  detail,
  percent,
}: {
  label: string;
  value: string;
  detail: string;
  percent: number;
}) {
  return (
    <div className="environment-gauge">
      <span>{label}</span>
      <div
        className="gauge-dial"
        style={
          {
            "--gauge-value": `${Math.round(percent) * 3.6}deg`,
          } as React.CSSProperties
        }
      >
        <div>
          <strong>{value}</strong>
          <small>{detail}</small>
        </div>
      </div>
    </div>
  );
}

function SummaryGraphs({
  metrics,
  pefr,
}: {
  metrics: { label: string; value: number; tone: string }[];
  pefr: PulmonaryRecord[];
}) {
  const max = Math.max(1, ...pefr.map((record) => record.value));
  return (
    <div className="summary-graphs">
      <section>
        <h3>Monthly overview</h3>
        {metrics.map((metric) => (
          <div className="summary-bar" key={metric.label}>
            <span>{metric.label}</span>
            <div>
              <i
                className={metric.tone}
                style={{ width: `${Math.min(100, metric.value)}%` }}
              />
            </div>
            <strong>{metric.value}%</strong>
          </div>
        ))}
      </section>
      <section>
        <h3>PEFR trend</h3>
        {pefr.length ? (
          <div className="pefr-chart">
            {pefr.map((record, index) => (
              <div key={`${record.date}-${index}`}>
                <i
                  style={{
                    height: `${Math.max(8, (record.value / max) * 100)}%`,
                  }}
                  title={`${record.value} L/min on ${record.date}`}
                />
                <small>{new Date(`${record.date}T12:00:00`).getDate()}</small>
              </div>
            ))}
          </div>
        ) : (
          <p>No PEFR readings recorded for this month.</p>
        )}
        <small className="chart-note">PEFR (L/min) by day of month</small>
      </section>
    </div>
  );
}

function ActionPlan({
  kind,
  medicines,
  emergency,
  close,
}: {
  kind: "some" | "hard";
  medicines: AddedInhaler[];
  emergency: boolean;
  close: () => void;
}) {
  const airsupra = medicines.some((m) => m.brand.includes("Airsupra")),
    symbicort = medicines.some(
      (m) => m.brand.includes("Symbicort") || m.brand.includes("Breyna"),
    ),
    albuterol = medicines.some(
      (m) => m.generic.includes("albuterol") && !m.brand.includes("Airsupra"),
    );
  if (kind === "some")
    return (
      <Modal title="Your yellow-zone reminder" close={close}>
        <div className="plan-copy">
          <p>
            <strong>
              If your clinician prescribed ICS–formoterol as your reliever:
            </strong>{" "}
            take 1 puff as written in your personalized asthma action plan;
            repeat only according to that plan.
          </p>
          <p>
            If you need a reliever most days for more than 1–2 weeks, contact
            your provider because your asthma therapy may need review.
          </p>
          <p>
            If symptoms worsen, your reliever is not helping, or you have
            trouble speaking or normal activity, seek urgent medical care.
          </p>
        </div>
        <button className="primary-button" onClick={close}>
          Done
        </button>
      </Modal>
    );
  return (
    <Modal
      title={emergency ? "Call 911 now" : "Urgent breathing plan"}
      close={close}
    >
      <div className="emergency-banner">
        {emergency
          ? "One or more danger signs are present. Call 911 or go to the emergency department now. Do not wait for the app."
          : "Hard breathing needs urgent assessment. Follow your written plan and contact urgent medical care now."}
      </div>
      <div className="plan-copy">
        <h3>Medication reminder</h3>
        {airsupra ? (
          <>
            <p>
              <strong>Airsupra saved:</strong> if your clinician prescribed it
              as your reliever, one FDA-labeled dose is 2 puffs. Do not exceed 6
              doses (12 puffs) in 24 hours.
            </p>
          </>
        ) : symbicort ? (
          <p>
            <strong>Symbicort/Breyna saved as a rescue medicine:</strong> Use it
            for symptoms only if your clinician prescribed a specific AIR/MART
            action plan. Follow that plan&apos;s exact dose and daily maximum.
            If it is not helping, or you need more than the prescribed maximum,
            seek urgent medical care.
          </p>
        ) : albuterol ? (
          <p>
            <strong>Albuterol saved:</strong> use the urgent dose written in
            your clinician-approved action plan, preferably with a spacer. If it
            is not helping or relief lasts less than 3 hours, call 911 or go to
            the ER.
          </p>
        ) : (
          <p>
            Use only the rescue medicine and dose in your clinician-approved
            written action plan.
          </p>
        )}
        <p>
          <strong>Oral prednisone:</strong> start it only when a prescriber has
          already provided the medication and exact dose for this situation.
          LibreAer will not choose a dose.
        </p>
      </div>
      <button className="danger-button" onClick={close}>
        I am getting help
      </button>
    </Modal>
  );
}

function Questionnaires({
  diagnosis,
  act,
  setAct,
  cat,
  setCat,
  scores,
  saveScore,
  exacerbations,
  hospitalizations,
}: {
  diagnosis: string;
  act: number[];
  setAct: (x: number[]) => void;
  cat: number[];
  setCat: (x: number[]) => void;
  scores: ScoreRecord[];
  saveScore: (x: "ACT" | "CAT") => void;
  exacerbations: number;
  hospitalizations: number;
}) {
  const asthma = diagnosis.includes("Asthma"),
    copd = diagnosis.includes("COPD"),
    catTotal = cat.reduce((a, b) => a + b, 0),
    gold = getGoldGroup(catTotal, exacerbations, hospitalizations);
  return (
    <section className="subscreen">
      <p className="section-kicker">TRACK OVER TIME</p>
      <h1>Questionnaires</h1>
      <p className="section-intro">
        Showing the validated score matched to your profile diagnosis. Choose
        the response that best describes the past 4 weeks.
      </p>
      {asthma && (
        <ScoreCard
          kind="ACT"
          title="Asthma Control Test (ACT)"
          note="Five items scored 1–5; total 5–25. Higher is better."
          items={ACT_ITEMS}
          values={act}
          min={1}
          setValues={setAct}
          total={act.reduce((a, b) => a + b, 0)}
          onSave={() => saveScore("ACT")}
        />
      )}{" "}
      {copd && (
        <>
          <ScoreCard
            kind="CAT"
            title="COPD Assessment Test (CAT)"
            note="Eight items scored 0–5; total 0–40. Higher means greater impact."
            items={CAT_ITEMS}
            values={cat}
            min={0}
            setValues={setCat}
            total={catTotal}
            onSave={() => saveScore("CAT")}
          />
          <div className="gold-result">
            <span>GOLD A/B/E ESTIMATE</span>
            <strong>Group {gold}</strong>
            <p>
              {gold === "E"
                ? "Two or more moderate exacerbations or at least one hospitalization in the past year."
                : gold === "B"
                  ? "CAT is 10 or higher with no high-risk exacerbation history."
                  : "CAT is below 10 with no high-risk exacerbation history."}
            </p>
            <small>
              Requires spirometrically confirmed COPD. Update exacerbations and
              hospitalizations in Clinical review.
            </small>
          </div>
        </>
      )}{" "}
      {!asthma && !copd && (
        <div className="history-card">
          <h3>No disease-specific score yet</h3>
          <p>
            Update the diagnosis in Profile after it is confirmed to see ACT or
            CAT.
          </p>
        </div>
      )}
      <div className="history-card">
        <h3>Saved scores</h3>
        {scores.filter(
          (s) => (asthma && s.kind === "ACT") || (copd && s.kind === "CAT"),
        ).length ? (
          scores
            .filter(
              (s) => (asthma && s.kind === "ACT") || (copd && s.kind === "CAT"),
            )
            .slice()
            .reverse()
            .map((s, i) => (
              <div key={i}>
                <strong>
                  {s.kind} {s.score}
                </strong>
                <span>{formatDateTime(s.createdAt)}</span>
              </div>
            ))
        ) : (
          <p>No matching scores saved yet.</p>
        )}
      </div>
    </section>
  );
}
function ScoreCard({
  kind,
  title,
  note,
  items,
  values,
  min,
  setValues,
  total,
  onSave,
}: {
  kind: "ACT" | "CAT";
  title: string;
  note: string;
  items: ScoreItem[];
  values: number[];
  min: number;
  setValues: (x: number[]) => void;
  total: number;
  onSave: () => void;
}) {
  const interpretation =
    kind === "ACT"
      ? total >= 20
        ? "Well controlled"
        : total >= 16
          ? "Not well controlled"
          : "Very poorly controlled — prompt review"
      : total < 10
        ? "Lower impact"
        : total <= 20
          ? "Medium impact"
          : total <= 30
            ? "High impact"
            : "Very high impact";
  return (
    <section className="score-card">
      <div className="score-head">
        <div>
          <h2>{title}</h2>
          <p>{note}</p>
          <span className="score-meaning">{interpretation}</span>
        </div>
        <strong>{total}</strong>
      </div>
      {items.map((item, i) => (
        <fieldset className="score-item" key={item.label}>
          <legend>
            {i + 1}. {item.label}
          </legend>
          {item.options ? (
            <div className="answer-list">
              {item.options.map((option, n) => (
                <button
                  type="button"
                  className={values[i] === n + 1 ? "selected" : ""}
                  key={option}
                  onClick={() =>
                    setValues(values.map((v, j) => (j === i ? n + 1 : v)))
                  }
                >
                  <b>{n + 1}</b>
                  <span>{option}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="anchor-row">
                <small>{item.low}</small>
                <small>{item.high}</small>
              </div>
              <div className="score-buttons">
                {Array.from({ length: 6 - min }, (_, n) => n + min).map((n) => (
                  <button
                    type="button"
                    className={values[i] === n ? "selected" : ""}
                    aria-label={`${item.label}: ${n}`}
                    key={n}
                    onClick={() =>
                      setValues(values.map((v, j) => (j === i ? n : v)))
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </>
          )}
        </fieldset>
      ))}
      <button className="primary-button" onClick={onSave}>
        Save score with date & time
      </button>
      <p className="form-note">
        ACT questions and answer choices follow the official adult Asthma
        Control Test. This educational result does not replace professional
        assessment.
      </p>
    </section>
  );
}

function RescueCalendar({
  logs,
  feelingLogs,
  todayFeeling,
  pulmonaryRecords,
  medicines,
  openMedicationCatalog,
  deleteLog,
  setDateFeeling,
  addDateMedication,
}: {
  logs: RescueRecord[];
  feelingLogs: FeelingRecord[];
  todayFeeling: Feeling;
  pulmonaryRecords: PulmonaryRecord[];
  medicines: AddedInhaler[];
  openMedicationCatalog: () => void;
  deleteLog: (createdAt: string) => void;
  setDateFeeling: (date: Date, feeling: Feeling) => void;
  addDateMedication: (
    date: Date,
    medicine: AddedInhaler,
    kind: "scheduled" | "prn" | "rescue" | "steroid",
  ) => void;
}) {
  const now = new Date(),
    [view, setView] = useState(new Date(now.getFullYear(), now.getMonth(), 1)),
    [summaryOpen, setSummaryOpen] = useState(false),
    [selectedDate, setSelectedDate] = useState<Date | null>(null),
    year = view.getFullYear(),
    month = view.getMonth(),
    days = new Date(year, month + 1, 0).getDate(),
    first = new Date(year, month, 1).getDay(),
    minYear = now.getFullYear() - 100,
    maxYear = now.getFullYear() + 100;
  const dayLogs = new Map<number, RescueRecord[]>(),
    dayFeelings = new Map<number, Feeling>();
  logs.forEach((x) => {
    const d = new Date(x.createdAt);
    if (d.getFullYear() === year && d.getMonth() === month)
      dayLogs.set(d.getDate(), [...(dayLogs.get(d.getDate()) ?? []), x]);
  });
  feelingLogs.forEach((x) => {
    const d = new Date(x.createdAt);
    if (d.getFullYear() === year && d.getMonth() === month)
      dayFeelings.set(d.getDate(), x.feeling);
  });
  if (year === now.getFullYear() && month === now.getMonth())
    dayFeelings.set(now.getDate(), todayFeeling);
  const shift = (amount: number) => {
    const next = new Date(year, month + amount, 1);
    if (next >= new Date(minYear, 0, 1) && next <= new Date(maxYear, 11, 1))
      setView(next);
  };
  const isFuture = view > new Date(now.getFullYear(), now.getMonth(), 1),
    elapsed = isFuture
      ? 0
      : year === now.getFullYear() && month === now.getMonth()
        ? now.getDate()
        : days,
    monthLogs = logs.filter((x) => {
      const d = new Date(x.createdAt);
      return d.getFullYear() === year && d.getMonth() === month;
    }),
    standing = medicines.filter(
      (m) => dailyDoseCount(m.frequency) > 0 && !m.category.includes("SABA"),
    ),
    expected =
      elapsed *
      standing.reduce((sum, m) => sum + dailyDoseCount(m.frequency), 0),
    taken = standing.reduce((monthTotal, medicine) => {
      const prescribedPerDay = dailyDoseCount(medicine.frequency);
      return (
        monthTotal +
        Array.from({ length: elapsed }, (_, index) => index + 1).reduce(
          (medicineTotal, day) => {
            const recorded = monthLogs.filter(
              (entry) =>
                entry.kind === "scheduled" &&
                entry.medicine === medicine.brand &&
                new Date(entry.createdAt).getDate() === day,
            ).length;
            return medicineTotal + Math.min(recorded, prescribedPerDay);
          },
          0,
        )
      );
    }, 0),
    rescueDays = new Set(
      monthLogs
        .filter((x) => x.kind === "rescue" || x.kind === "prn")
        .map((x) => new Date(x.createdAt).getDate()),
    ).size,
    monthFeelings = feelingLogs.filter((x) => {
      const d = new Date(x.createdAt);
      return d.getFullYear() === year && d.getMonth() === month;
    }),
    counts = {
      good: monthFeelings.filter((x) => x.feeling === "good").length,
      some: monthFeelings.filter((x) => x.feeling === "some").length,
      hard: monthFeelings.filter((x) => x.feeling === "hard").length,
    },
    pct = (n: number, d: number) =>
      d ? Math.min(100, Math.round((n / d) * 100)) : 0;
  const stats = [
    `Standing inhaler compliance: ${taken}/${expected} doses (${pct(taken, expected)}%)`,
    `Days rescue inhalers used: ${rescueDays} (${pct(rescueDays, elapsed)}%)`,
    `Good breathing: ${counts.good} days (${pct(counts.good, elapsed)}%)`,
    `Some symptoms: ${counts.some} days (${pct(counts.some, elapsed)}%)`,
    `Hard breathing: ${counts.hard} days (${pct(counts.hard, elapsed)}%)`,
    `Days included in summary: ${elapsed}`,
  ];
  const summaryMetrics = [
      {
        label: "Standing medication",
        value: pct(taken, expected),
        tone: "teal",
      },
      {
        label: "Rescue-use days",
        value: pct(rescueDays, elapsed),
        tone: "red",
      },
      {
        label: "Good breathing",
        value: pct(counts.good, elapsed),
        tone: "green",
      },
      {
        label: "Some symptoms",
        value: pct(counts.some, elapsed),
        tone: "yellow",
      },
      {
        label: "Hard breathing",
        value: pct(counts.hard, elapsed),
        tone: "red",
      },
    ],
    pefrMonth = pulmonaryRecords
      .filter(
        (record) =>
          record.kind === "PEFR" &&
          new Date(`${record.date}T12:00:00`).getFullYear() === year &&
          new Date(`${record.date}T12:00:00`).getMonth() === month,
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  const dailyRescueCounts = Array.from({ length: days }, (_, index) => {
    const day = index + 1,
      count = (dayLogs.get(day) ?? []).filter(
        (entry) => entry.kind === "rescue" || entry.kind === "prn",
      ).length;
    return { day, count };
  }).filter((item) => item.count > 0);
  const downloadSummary = () =>
    downloadChartPdf(
      `LibreAer Monthly Summary - ${view.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`,
      summaryMetrics,
      pefrMonth,
      dailyRescueCounts.map((item) => ({
        label: `${view.toLocaleDateString(undefined, { month: "short" })} ${item.day}`,
        count: item.count,
      })),
    );
  const selectedEntries = selectedDate
      ? logs.filter(
          (log) =>
            new Date(log.createdAt).toDateString() ===
            selectedDate.toDateString(),
        )
      : [],
    selectedFeeling =
      selectedDate?.toDateString() === now.toDateString()
        ? todayFeeling
        : selectedDate
          ? feelingLogs.find(
              (log) =>
                new Date(log.createdAt).toDateString() ===
                selectedDate.toDateString(),
            )?.feeling
          : undefined;
  return (
    <>
      <section className="subscreen">
        <h1>Medication use</h1>
        <p className="section-intro">
          Select any date to add or update a breathing smiley and medication
          use.
        </p>
        <div className="calendar-card">
          <div className="calendar-nav">
            <button onClick={() => shift(-1)} aria-label="Previous month">
              ‹
            </button>
            <h2>
              {view.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </h2>
            <button onClick={() => shift(1)} aria-label="Next month">
              ›
            </button>
            <input
              aria-label="Choose month"
              type="month"
              min={`${minYear}-01`}
              max={`${maxYear}-12`}
              value={`${year}-${String(month + 1).padStart(2, "0")}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split("-").map(Number);
                setView(new Date(y, m - 1, 1));
              }}
            />
          </div>
          <div className="weekdays">
            {"SMTWTFS".split("").map((x, i) => (
              <span key={i}>{x}</span>
            ))}
          </div>
          <div className="calendar-grid">
            {Array.from({ length: first }).map((_, i) => (
              <i key={`e${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const entries = dayLogs.get(d) ?? [],
                feeling = dayFeelings.get(d),
                rescueCount = entries.filter(
                  (entry) => entry.kind === "rescue" || entry.kind === "prn",
                ).length,
                date = new Date(year, month, d);
              return (
                <button
                  type="button"
                  aria-label={`Edit ${date.toLocaleDateString()}`}
                  className={`${feeling ? `feeling-${feeling}` : ""} ${d === now.getDate() && month === now.getMonth() && year === now.getFullYear() ? "today" : ""}`.trim()}
                  onClick={() => setSelectedDate(date)}
                  key={d}
                >
                  <span>
                    {d}
                    {feeling ? ` ${FACES[feeling]}` : ""}
                  </span>
                  {rescueCount > 0 && (
                    <small className="daily-rescue-count">
                      Rescue ×{rescueCount}
                    </small>
                  )}
                  <span className="day-entries">
                    {entries.slice(0, 2).map((entry, i) => (
                      <b
                        className={
                          entry.kind === "steroid"
                            ? "steroid-entry"
                            : entry.kind === "rescue" || entry.kind === "prn"
                              ? "rescue-entry"
                              : "standing-entry"
                        }
                        key={i}
                      >
                        {entry.medicine.split(" /")[0]}
                      </b>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <details className="rescue-history recent-entries">
          <summary>
            <span>Recent entries</span>
            <i aria-hidden="true">⌄</i>
          </summary>
          <div className="recent-entries-content">
          {logs.length ? (
            logs
              .slice()
              .reverse()
              .slice(0, 30)
              .map((x, i) => (
                <div key={`${x.createdAt}-${i}`}>
                  <span
                    className={
                      x.kind === "steroid"
                        ? "steroid-dot"
                        : x.kind === "rescue" || x.kind === "prn"
                          ? "rescue-dot"
                          : "standing-dot"
                    }
                  />
                  <p>
                    <strong>{x.medicine}</strong>
                    <small>
                      {x.kind === "scheduled"
                        ? "Taken"
                        : x.kind === "steroid"
                          ? "Oral steroid"
                          : x.kind === "prn"
                            ? "PRN"
                            : "Rescue"}{" "}
                      • {formatDateTime(x.createdAt)}
                    </small>
                  </p>
                  <button
                    className="delete-entry"
                    onClick={() => deleteLog(x.createdAt)}
                    aria-label={`Delete ${x.medicine} entry`}
                  >
                    ×
                  </button>
                </div>
              ))
          ) : (
            <p>No medication use recorded.</p>
          )}
          </div>
        </details>
        <div className="summary-card">
          <h3>Monthly summary</h3>
          <p>
            View medication compliance, rescue-use days, and breathing check-ins
            for this month.
          </p>
          <button
            className="primary-button"
            onClick={() => setSummaryOpen(true)}
          >
            Monthly summary
          </button>
        </div>
      </section>
      {selectedDate && (
        <Modal
          title={selectedDate.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
          close={() => setSelectedDate(null)}
        >
          <div className="calendar-editor">
            <section>
              <h3>How was your breathing?</h3>
              <div className="calendar-feelings">
                {(["good", "some", "hard"] as Feeling[]).map((next) => (
                  <button
                    type="button"
                    className={
                      selectedFeeling === next ? `selected ${next}` : ""
                    }
                    aria-pressed={selectedFeeling === next}
                    onClick={() => setDateFeeling(selectedDate, next)}
                    key={next}
                  >
                    <span>{FACES[next]}</span>
                    <strong>
                      {next === "good"
                        ? "Good"
                        : next === "some"
                          ? "Some symptoms"
                          : "Hard"}
                    </strong>
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3>Add medication</h3>
              <button
                type="button"
                className="calendar-catalog-button"
                onClick={openMedicationCatalog}
              >
                + Add a medication
              </button>
              {medicines.length ? (
                <div className="calendar-medications">
                  {medicines.map((m) => {
                    const rescue =
                        m.category.includes("SABA") ||
                        m.category === "ICS–LABA",
                      steroid = m.category === "Oral systemic corticosteroid";
                    return (
                      <div key={m.brand}>
                        <span>
                          <strong>{m.brand.split(" /")[0]}</strong>
                          <small>{m.frequency}</small>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            addDateMedication(
                              selectedDate,
                              m,
                              steroid ? "steroid" : "scheduled",
                            )
                          }
                        >
                          + {steroid ? "Steroid" : "Taken"}
                        </button>
                        {(m.prn || rescue) && (
                          <button
                            type="button"
                            className="rescue-add"
                            onClick={() =>
                              addDateMedication(
                                selectedDate,
                                m,
                                rescue ? "rescue" : "prn",
                              )
                            }
                          >
                            + {rescue ? "Rescue" : "PRN"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="form-note">
                  Add a prescribed medication, then record it for this day.
                </p>
              )}
            </section>
            <section>
              <h3>Entries for this day</h3>
              {selectedEntries.length ? (
                <div className="calendar-day-log">
                  {selectedEntries.map((entry) => (
                    <div key={entry.createdAt}>
                      <span>
                        <strong>{entry.medicine.split(" /")[0]}</strong>
                        <small>
                          {entry.kind === "scheduled"
                            ? "Taken"
                            : entry.kind === "steroid"
                              ? "Oral steroid"
                              : entry.kind === "prn"
                                ? "PRN"
                                : "Rescue"}
                        </small>
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteLog(entry.createdAt)}
                        aria-label={`Delete ${entry.medicine} entry`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="form-note">
                  No medication use recorded for this day.
                </p>
              )}
            </section>
            <button
              className="primary-button"
              onClick={() => setSelectedDate(null)}
            >
              Done
            </button>
          </div>
        </Modal>
      )}
      {summaryOpen && (
        <Modal
          title={`${view.toLocaleDateString(undefined, { month: "long", year: "numeric" })} monthly summary`}
          close={() => setSummaryOpen(false)}
        >
          <div className="summary-modal">
            <div className="summary-actions">
              <p>Your recorded statistics</p>
              <button type="button" onClick={downloadSummary}>
                Download as PDF
              </button>
            </div>
            <SummaryGraphs metrics={summaryMetrics} pefr={pefrMonth} />
            <div className="summary-stats">
              {stats.map((stat, index) => (
                <div key={stat}>
                  <span>{["✓", "↗", "☺", "◐", "!", "▦"][index]}</span>
                  <strong>{stat}</strong>
                </div>
              ))}
            </div>
            <div className="daily-rescue-summary">
              <h3>Rescue inhaler uses by day</h3>
              {dailyRescueCounts.length ? (
                dailyRescueCounts.map((item) => (
                  <div key={item.day}>
                    <span>
                      {view.toLocaleDateString(undefined, { month: "short" })}{" "}
                      {item.day}
                    </span>
                    <strong>
                      {item.count} use{item.count === 1 ? "" : "s"}
                    </strong>
                  </div>
                ))
              ) : (
                <p>No rescue inhaler use recorded.</p>
              )}
            </div>
            <p className="form-note">
              This summary is patient-recorded and is not a substitute for
              clinical assessment.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}

function ClinicalReview({
  review,
  patient,
  latestAct,
  latestCat,
  rescue7,
  edVisits,
  setEdVisits,
  hospitalizations,
  setHospitalizations,
  intubations,
  setIntubations,
  exacerbations,
  setExacerbations,
}: {
  review: { title: string; detail: string; gold?: string };
  patient: Patient;
  latestAct?: ScoreRecord;
  latestCat?: ScoreRecord;
  rescue7: number;
  edVisits: number;
  setEdVisits: (x: number) => void;
  hospitalizations: number;
  setHospitalizations: (x: number) => void;
  intubations: number;
  setIntubations: (x: number) => void;
  exacerbations: number;
  setExacerbations: (x: number) => void;
}) {
  return (
    <section className="subscreen">
      <p className="section-kicker">GINA / GOLD–INFORMED</p>
      <h1>Clinical review</h1>
      <p className="section-intro">
        This is a screening summary—not a diagnosis, asthma severity label, COPD
        airflow grade, or treatment recommendation.
      </p>
      <div className="review-inputs">
        <h3>In the past 12 months</h3>
        <label>
          Emergency-department visits
          <input
            type="number"
            min="0"
            value={edVisits}
            onChange={(e) => setEdVisits(Number(e.target.value))}
          />
        </label>
        <label>
          Hospitalizations for breathing
          <input
            type="number"
            min="0"
            value={hospitalizations}
            onChange={(e) => setHospitalizations(Number(e.target.value))}
          />
        </label>
        <label>
          Intubations
          <input
            type="number"
            min="0"
            value={intubations}
            onChange={(e) => setIntubations(Number(e.target.value))}
          />
        </label>
        <label>
          Other flare-ups needing steroids or antibiotics
          <input
            type="number"
            min="0"
            value={exacerbations}
            onChange={(e) => setExacerbations(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="review-result">
        <span>REVIEW ESTIMATE</span>
        <h2>{review.title}</h2>
        <p>{review.detail}</p>
        {review.gold && (
          <div className="gold-group">
            <b>{review.gold}</b>
            <small>
              COPD A/B/E grouping requires confirmed COPD and clinical review.
              Airflow grade requires post-bronchodilator spirometry.
            </small>
          </div>
        )}
      </div>
      <div className="evidence-grid">
        <div>
          <span>Diagnosis</span>
          <b>{patient.diagnosis}</b>
        </div>
        <div>
          <span>Serum eosinophils</span>
          <b>
            {patient.eosinophils
              ? `${patient.eosinophils} cells/µL`
              : "Not saved"}
          </b>
        </div>
        <div>
          <span>Latest ACT</span>
          <b>{latestAct?.score ?? "Not saved"}</b>
        </div>
        <div>
          <span>Latest CAT</span>
          <b>{latestCat?.score ?? "Not saved"}</b>
        </div>
        <div>
          <span>Rescue, 7 days</span>
          <b>{rescue7}</b>
        </div>
        <div>
          <span>Intubations, 12 months</span>
          <b>{intubations}</b>
        </div>
      </div>
      <p className="guideline-note">
        Asthma severity and biologic eligibility require clinician assessment.
        Serum eosinophil counts can vary and should be interpreted with
        treatment timing, clinical history, and other biomarkers. COPD diagnosis
        and airflow grade cannot be determined without spirometry.
      </p>
      <div className="source-links">
        <a
          href="https://ginasthma.org/2026-gina-summary-guide/"
          target="_blank"
        >
          GINA 2026
        </a>
        <a
          href="https://goldcopd.org/2026-gold-report-and-pocket-guide/"
          target="_blank"
        >
          GOLD 2026
        </a>
      </div>
    </section>
  );
}

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">LIBREAER</p>
            <h2>{title}</h2>
          </div>
          {close && <button onClick={close}>×</button>}
        </div>
        {children}
      </section>
    </div>
  );
}
function getGoldGroup(
  cat: number,
  exacerbations: number,
  hospitalizations: number,
) {
  return hospitalizations >= 1 || exacerbations >= 2
    ? "E"
    : cat >= 10
      ? "B"
      : "A";
}
function dailyDoseCount(frequency: string) {
  if (frequency === "Once daily") return 1;
  if (frequency === "Twice daily") return 2;
  if (frequency === "3 times daily") return 3;
  if (frequency === "4 times daily") return 4;
  return 0;
}
function defaultNextDoseDate(frequency: string) {
  const days = frequency.includes("8 weeks")
    ? 56
    : frequency.includes("2 weeks")
      ? 14
      : 28;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
function nextDoseFrom(frequency: string, lastDose: string) {
  if (!lastDose) return defaultNextDoseDate(frequency);
  const days = frequency.includes("8 weeks")
      ? 56
      : frequency.includes("2 weeks")
        ? 14
        : 28,
    date = new Date(`${lastDose}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
function downloadChartPdf(
  title: string,
  metrics: { label: string; value: number; tone: string }[],
  pefr: PulmonaryRecord[],
  rescue: { label: string; count: number }[],
) {
  const clean = (value: string) =>
      value
        .normalize("NFKD")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/([\\()])/g, "\\$1"),
    text = (value: string, x: number, y: number, size = 10) =>
      `BT /F1 ${size} Tf ${x} ${y} Td (${clean(value)}) Tj ET`,
    colors: Record<string, string> = {
      teal: "0.08 0.58 0.58",
      green: "0.20 0.60 0.36",
      yellow: "0.82 0.62 0.18",
      red: "0.77 0.25 0.28",
    },
    commands = [
      "1 1 1 rg 0 0 612 792 re f",
      "0.04 0.22 0.27 rg",
      text(title, 48, 746, 18),
      "0.36 0.48 0.51 rg",
      text("Patient-recorded monthly overview", 48, 724, 9),
      "0.04 0.22 0.27 rg",
      text("Compliance and symptom overview", 48, 690, 12),
    ];
  metrics.forEach((metric, index) => {
    const y = 655 - index * 36,
      width = Math.max(0, Math.min(100, metric.value)) * 3.05;
    commands.push(
      "0.88 0.92 0.92 rg",
      `205 ${y - 4} 305 12 re f`,
      `${colors[metric.tone] ?? colors.teal} rg`,
      `205 ${y - 4} ${width.toFixed(1)} 12 re f`,
      "0.10 0.28 0.32 rg",
      text(metric.label, 48, y, 9),
      text(`${metric.value}%`, 520, y, 9),
    );
  });
  commands.push(
    "0.04 0.22 0.27 rg",
    text("PEFR trend (L/min)", 48, 468, 12),
    "0.70 0.78 0.79 RG 0.8 w",
    "70 285 m 70 445 l 548 445 l S",
  );
  if (pefr.length) {
    const max = Math.max(...pefr.map((record) => record.value), 1),
      min = Math.min(...pefr.map((record) => record.value)),
      range = Math.max(1, max - min),
      points = pefr.map((record, index) => ({
        x: pefr.length === 1 ? 309 : 70 + index * (478 / (pefr.length - 1)),
        y: 300 + ((record.value - min) / range) * 130,
        value: record.value,
        date: record.date,
      }));
    commands.push(
      "0.05 0.55 0.62 RG 2.4 w",
      `${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} m ${points
        .slice(1)
        .map((point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)} l`)
        .join(" ")} S`,
    );
    points.forEach((point, index) => {
      commands.push(
        "0.05 0.55 0.62 rg",
        `${(point.x - 3).toFixed(1)} ${(point.y - 3).toFixed(1)} 6 6 re f`,
        "0.25 0.38 0.41 rg",
        text(String(point.value), point.x - 10, point.y + 9, 7),
      );
      if (
        index === 0 ||
        index === points.length - 1 ||
        index % Math.ceil(points.length / 5) === 0
      )
        commands.push(text(point.date.slice(5), point.x - 12, 275, 7));
    });
  } else
    commands.push(
      "0.36 0.48 0.51 rg",
      text("No PEFR readings recorded for this month.", 82, 365, 10),
    );
  commands.push(
    "0.04 0.22 0.27 rg",
    text("Rescue inhaler uses by day", 48, 238, 12),
  );
  const rescueShown = rescue.slice(-6),
    rescueMax = Math.max(1, ...rescueShown.map((item) => item.count));
  if (rescueShown.length) {
    rescueShown.forEach((item, index) => {
      const y = 207 - index * 25,
        width = (item.count / rescueMax) * 250;
      commands.push(
        "0.92 0.86 0.86 rg",
        `180 ${y - 4} 250 10 re f`,
        "0.77 0.25 0.28 rg",
        `180 ${y - 4} ${width.toFixed(1)} 10 re f`,
        "0.10 0.28 0.32 rg",
        text(item.label, 48, y, 8),
        text(`${item.count} use${item.count === 1 ? "" : "s"}`, 445, y, 8),
      );
    });
  } else
    commands.push(
      "0.36 0.48 0.51 rg",
      text("No rescue inhaler use recorded.", 48, 205, 9),
    );
  commands.push(
    "0.38 0.46 0.48 rg",
    text(
      "This summary is patient-recorded and is not a substitute for clinical assessment.",
      48,
      35,
      8,
    ),
  );
  const content = commands.join("\n"),
    objects = [
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
      "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
      `5 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    ];
  let pdf = "%PDF-1.4\n",
    offsets = [0];
  objects.forEach((object) => {
    offsets.push(pdf.length);
    pdf += `${object}\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => String(offset).padStart(10, "0") + " 00000 n ")
    .join(
      "\n",
    )}\ntrailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const blob = new Blob([new TextEncoder().encode(pdf)], {
      type: "application/pdf",
    }),
    url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = `libreaer-monthly-summary-${new Date().toISOString().slice(0, 10)}.pdf`;
  link.style.display = "none";
  document.body.appendChild(link);
  const opened = window.open(url, "_blank");
  if (!opened) link.click();
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 60000);
}
function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
function getRescueSafety(m: AddedInhaler, count: number) {
  if (m.brand.includes("Airsupra")) {
    if (count >= 6)
      return `You recorded ${count} Airsupra doses in 24 hours. You have reached the FDA-labeled maximum of 6 doses (12 inhalations); do not take more than the prescribed maximum.`;
    if (count === 5)
      return "You have recorded 5 Airsupra doses in 24 hours and are approaching the FDA-labeled maximum of 6 doses.";
  }
  if (m.brand.includes("Combivent")) {
    if (count >= 6)
      return `You recorded ${count} Combivent uses in 24 hours. You have reached the FDA-labeled maximum of 6 inhalations; do not exceed it.`;
    if (count === 5)
      return "You have recorded 5 Combivent uses in 24 hours and are approaching the FDA-labeled maximum of 6 inhalations.";
  }
  if (m.category === "SABA") {
    if (count >= 6)
      return `You recorded ${count} uses in 24 hours. FDA labels for albuterol and levalbuterol generally direct use every 4–6 hours and say more frequent use is not recommended. Contact your care team now.`;
    if (count === 5)
      return "You have recorded 5 uses in 24 hours and are approaching the most frequent FDA-labeled interval. Review your action plan and contact your care team.";
  }
  if (m.category === "ICS–LABA" && count >= 3)
    return "This ICS–LABA has no FDA-labeled rescue-use limit because U.S. labeling does not designate it as a rescue inhaler. Follow only the personalized maximum given by your prescriber and contact them about frequent use.";
  return "";
}
function getPatientStatus(
  patient: Patient,
  act: number | undefined,
  cat: number | undefined,
  hosp: number,
  exac: number,
  meds: AddedInhaler[],
) {
  const categories = meds.map((m) => m.category);
  if (patient.diagnosis.includes("Asthma")) {
    if (act === undefined) return "Asthma • Complete ACT to estimate control";
    const control =
      act >= 20
        ? "well controlled"
        : act >= 16
          ? "not well controlled"
          : "very poorly controlled";
    const intensity = categories.includes("ICS–LAMA–LABA")
      ? "higher-intensity asthma pattern"
      : categories.includes("ICS–LABA")
        ? "moderate asthma pattern"
        : categories.some((c) => c.includes("ICS"))
          ? "mild asthma pattern"
          : "asthma — controller review needed";
    return `Provisional: ${intensity}, ${control}`;
  }
  if (patient.diagnosis.includes("COPD")) {
    if (cat === undefined)
      return "COPD • Complete CAT to estimate symptom group";
    const group =
      hosp >= 1 || exac >= 2
        ? "GOLD Group E pattern"
        : cat >= 10
          ? "GOLD Group B pattern"
          : "GOLD Group A pattern";
    const impact =
      cat < 10
        ? "lower impact"
        : cat <= 20
          ? "medium impact"
          : cat <= 30
            ? "high impact"
            : "very high impact";
    return `Provisional: ${group}, ${impact}`;
  }
  return patient.diagnosis;
}
function getReview(
  patient: Patient,
  act: number | undefined,
  cat: number | undefined,
  rescue7: number,
  ed: number,
  hosp: number,
  intub: number,
  exac: number,
  feeling: Feeling,
  meds: AddedInhaler[],
) {
  const urgent = hosp > 0 || ed > 0 || intub > 0;
  const asthmaConcern =
    (act !== undefined && act < 20) ||
    rescue7 > 2 ||
    feeling !== "good" ||
    urgent;
  const categories = meds.map((x) => x.category);
  const hasTriple = categories.includes("ICS–LAMA–LABA"),
    hasIcsLaba = categories.includes("ICS–LABA"),
    hasController = categories.some((x) => x.includes("ICS"));
  let title =
    intub > 0
      ? "High-risk history—prompt specialist review"
      : asthmaConcern
        ? "Control concerns—schedule clinical review"
        : "No current app-based control flag";
  let detail = asthmaConcern
    ? "Symptoms, rescue use, questionnaire score, recent urgent care, or intubation history suggest that inhaler technique, adherence, triggers and the written action plan should be reviewed."
    : "Current saved information does not trigger a control concern, but continue routine follow-up and your prescribed plan.";
  if (patient.diagnosis.includes("Asthma") && intub === 0) {
    if (!hasController) title = "Controller review needed before staging";
    else if (hasTriple && asthmaConcern)
      title = "Possible difficult-to-treat or severe asthma";
    else if (hasIcsLaba)
      title = `Provisional ${asthmaConcern ? "moderate-to-higher" : "moderate"} treatment intensity`;
    else
      title = `Provisional mild treatment intensity${asthmaConcern ? " with control concerns" : ""}`;
    detail +=
      " Asthma severity is confirmed retrospectively from the treatment needed after technique, adherence, dose and modifiable factors are assessed.";
  } else if (!patient.diagnosis.includes("Asthma")) {
    title =
      intub > 0
        ? "High-risk COPD history—prompt review"
        : "COPD symptom and exacerbation review";
    detail =
      "Use the CAT result, flare-up and intubation history, and spirometry with a clinician to assess COPD.";
  }
  let gold: string | undefined;
  if (patient.diagnosis.includes("COPD") && cat !== undefined) {
    gold =
      hosp >= 1 || exac >= 2 || intub > 0
        ? "Possible GOLD Group E"
        : cat >= 10
          ? "Possible GOLD Group B"
          : "Possible GOLD Group A";
  }
  const pattern = [...new Set(categories)].join(", ");
  if (pattern) detail += ` Saved medication pattern: ${pattern}.`;
  return { title, detail, gold };
}
