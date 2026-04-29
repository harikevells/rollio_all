// src/i18n.js
import * as RNLocalize from 'react-native-localize';
import I18n from 'i18n-js';

I18n.translations = {
  en: {
    welcome_small: 'Welcome !!!',
    select_language: 'Select Language',
    submit: 'Submit',
    home: 'Home',
    report: 'Report',
    attendance: 'Attendance',
    profile: 'Profile',
    staff: 'Staff',
    guest: 'Guest',
    checkpoint: 'Checkpoint',
    clocking_report: 'Clocking Report',
    language: 'Language',
  },
  ta: {
    welcome_small: 'வரவேற்பு !!!',
    select_language: 'மொழியைத் தேர்ந்தெடுங்கள்',
    submit: 'சமர்ப்பிக்கவும்',
    home: 'முகப்பு',
    report: 'அறிக்கை',
    attendance: 'பங்கேற்பு',
    profile: 'சுயவிவரம்',
    staff: 'பணியாளர்கள்',
    guest: 'விருந்தினர்',
    checkpoint: 'சரிபார்',
    clocking_report: 'காலச்செக் அறிக்கை',
    language: 'மொழி',
  },
  hi: {
    welcome_small: 'स्वागत !!!',
    select_language: 'भाषा चुनें',
    submit: 'जमा करें',
    home: 'होम',
    report: 'रिपोर्ट',
    attendance: 'उपस्थिति',
    profile: 'प्रोफाइल',
    staff: 'स्टाफ',
    guest: 'अतिथि',
    checkpoint: 'चेकपॉइंट',
    clocking_report: 'क्लॉकिंग रिपोर्ट',
    language: 'भाषा',
  },
  // Nepali
  ne: {
    welcome_small: 'स्वागत !!!',
    select_language: 'भाषा चयन गर्नुहोस्',
    submit: 'पेश गर्नुहोस्',
    home: 'गृहपृष्ठ',
    report: 'रिपोर्ट',
    attendance: 'उपस्थिती',
    profile: 'प्रोफाइल',
    staff: 'स्टाफ',
    guest: 'अतिथि',
    checkpoint: 'चेकपॉइन्ट',
    clocking_report: 'क्लोकिन्ग रिपोर्ट',
    language: 'भाषा',
  },
  // Malay
  ms: {
    welcome_small: 'Selamat Datang !!!',
    select_language: 'Pilih Bahasa',
    submit: 'Hantar',
    home: 'Laman Utama',
    report: 'Laporan',
    attendance: 'Kehadiran',
    profile: 'Profil',
    staff: 'Kakitangan',
    guest: 'Tetamu',
    checkpoint: 'Pemeriksaan',
    clocking_report: 'Laporan Jam',
    language: 'Bahasa',
  },
  kn: {
    welcome_small: 'ಸ್ವಾಗತ !!!',
    select_language: 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',
    submit: 'ಸಲ್ಲಿಸು',
    home: 'ಮುಖಪುಟ',
    report: ' ವರದಿ',
    attendance: 'ಹಾಜರಿ',
    profile: 'ಪ್ರೊಫೈಲ್',
    staff: 'ಸಿಬ್ಬಂದಿ',
    guest: 'ಅತಿಥಿ',
    checkpoint: 'ಚೆಕ್‌ಪಾಯಿಂಟ್',
    clocking_report: 'ಕ್ಲಾಕಿಂಗ್ ರಿಪೋರ್ಟ್',
    language: 'ಭಾಷೆ',
  },
  ml: {
    welcome_small: 'സ്വാഗതം !!!',
    select_language: 'ഭാഷ തിരഞ്ഞെടുക്കുക',
    submit: 'സമർപ്പിക്കുക',
    home: 'ഹോം',
    report: 'റിപ്പോർട്ട്',
    attendance: 'ഹാജരായി',
    profile: 'പ്രൊഫൈൽ',
    staff: 'സ്റ്റാഫ്',
    guest: 'അതിഥി',
    checkpoint: 'ചെക്ക്‌പോയിന്റ്',
    clocking_report: 'ക്ലോക്കിംഗ് റിപ്പോര്‍ട്ട്',
    language: 'ഭാഷ',
  },
  bn: {
    welcome_small: 'স্বাগত !!!',
    select_language: 'ভাষা নির্বাচন করুন',
    submit: 'জমা দিন',
    home: 'হোম',
    report: 'রিপোর্ট',
    attendance: 'হাজিরা',
    profile: 'প্রোফাইল',
    staff: 'স্টাফ',
    guest: 'অতিথি',
    checkpoint: 'চেকপয়েন্ট',
    clocking_report: 'ক্লকিং রিপোর্ট',
    language: 'ভাষা',
  },
};

I18n.fallbacks = true;

const fallback = { languageTag: 'en', isRTL: false };
const { languageTag } =
  RNLocalize.findBestAvailableLanguage(Object.keys(I18n.translations)) || fallback;

I18n.locale = languageTag;

export default I18n;
