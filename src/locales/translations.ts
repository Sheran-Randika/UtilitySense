import { LocaleCode } from "@/types/models";

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  nav: {
    home: string;
    utilities: string;
    add: string;
    insights: string;
    more: string;
    dashboard: string;
    electricity: string;
    water: string;
    appliances: string;
    waterActivities: string;
    meters: string;
    analytics: string;
    simulator: string;
    budgets: string;
    payments: string;
    leakDetection: string;
    events: string;
    tariffs: string;
    reports: string;
    rooms: string;
    settings: string;
    help: string;
  };
  common: {
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    offlineBadge: string;
    demoBanner: string;
    clearDemo: string;
  };
}

export const TRANSLATIONS: Record<LocaleCode, TranslationDictionary> = {
  en: {
    appName: "UtilitySense",
    tagline: "Track. Understand. Control. Save.",
    nav: {
      home: "Home",
      utilities: "Utilities",
      add: "Add",
      insights: "Insights",
      more: "More",
      dashboard: "Dashboard",
      electricity: "Electricity",
      water: "Water",
      appliances: "Appliances",
      waterActivities: "Water Activities",
      meters: "Meters",
      analytics: "Analytics",
      simulator: "What-If Simulator",
      budgets: "Budgets",
      payments: "Payments",
      leakDetection: "Leak Assistant",
      events: "Events Timeline",
      tariffs: "Tariffs",
      reports: "Reports",
      rooms: "Rooms",
      settings: "Settings",
      help: "Methodology & Help"
    },
    common: {
      save: "Save",
      cancel: "Cancel",
      delete: "Delete",
      edit: "Edit",
      add: "Add",
      offlineBadge: "Offline mode — saved locally",
      demoBanner: "Demo Mode Active — Sample Sri Lankan household data (isolated from real records)",
      clearDemo: "Clear Demo & Start Fresh"
    }
  },
  si: {
    appName: "UtilitySense",
    tagline: "මැන බලන්න. තේරුම් ගන්න. පාලනය කරන්න. ඉතිරි කරන්න.",
    nav: {
      home: "මුල් පිටුව",
      utilities: "සේවාවන්",
      add: "එක් කරන්න",
      insights: "විශ්ලේෂණ",
      more: "තවත්",
      dashboard: "ප්‍රධාන පුවරුව",
      electricity: "විදුලිය",
      water: "ජලය",
      appliances: "උපකරණ",
      waterActivities: "ජල භාවිතය",
      meters: "මීටර",
      analytics: "සංඛ්‍යාලේඛන",
      simulator: "ඉතිරි කිරීම් සිමියුලේටරය",
      budgets: "අයවැය",
      payments: "ගෙවීම්",
      leakDetection: "ජල කාන්දු පරීක්ෂාව",
      events: "සිදුවීම්",
      tariffs: "ගාස්තු ක්‍රම",
      reports: "වාර්තා",
      rooms: "කාමර",
      settings: "සැකසුම්",
      help: "ගණනය කිරීමේ ක්‍රමවේදය"
    },
    common: {
      save: "සුරකින්න",
      cancel: "අවලංගු කරන්න",
      delete: "මකන්න",
      edit: "සංස්කරණය",
      add: "එක් කරන්න",
      offlineBadge: "නොබැඳි ප්‍රකාරය — දේශීයව සුරැකේ",
      demoBanner: "ආදර්ශන දත්ත සක්‍රීයයි — සැබෑ ගෘහස්ථ දත්ත වලින් වෙන් කර ඇත",
      clearDemo: "ආදර්ශන දත්ත මකා අලුතින් අරඹන්න"
    }
  },
  ta: {
    appName: "UtilitySense",
    tagline: "கண்காணி. புரிந்துகொள். கட்டுப்படுத்து. சேமி.",
    nav: {
      home: "முகப்பு",
      utilities: "சேவைகள்",
      add: "சேர்",
      insights: "நுண்ணறிவு",
      more: "மேலும்",
      dashboard: "முகப்புப் பலகை",
      electricity: "மின்சாரம்",
      water: "நீர்",
      appliances: "சாதனங்கள்",
      waterActivities: "நீர் பயன்பாடு",
      meters: "மானிகள்",
      analytics: "பகுப்பாய்வு",
      simulator: "சேமிப்பு சிமுலேட்டர்",
      budgets: "பட்ஜெட்",
      payments: "கட்டணங்கள்",
      leakDetection: "கசிவு சோதனை",
      events: "நிகழ்வுகள்",
      tariffs: "கட்டண விகிதம்",
      reports: "அறிக்கைகள்",
      rooms: "அறைகள்",
      settings: "அமைப்புகள்",
      help: "கணக்கீட்டு முறை"
    },
    common: {
      save: "சேமி",
      cancel: "ரத்து",
      delete: "நீக்கு",
      edit: "திருத்து",
      add: "சேர்",
      offlineBadge: "ஆஃப்லைன் பயன்முறை — உள்ளூரில் சேமிக்கப்பட்டது",
      demoBanner: "மாதிரி தரவு செயலில் உள்ளது — உண்மையான தரவிலிருந்து பிரிக்கப்பட்டது",
      clearDemo: "மாதிரி தரவை அழித்து புதிதாக தொடங்கு"
    }
  }
};

export function t(locale: LocaleCode) {
  return TRANSLATIONS[locale] ?? TRANSLATIONS.en;
}
