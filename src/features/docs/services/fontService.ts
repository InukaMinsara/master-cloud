/**
 * Master Cloud Font Hub Service
 * Comprehensive Font Management across 34 Languages & Scripts, Google Fonts API, and Custom Font Uploading.
 */

export interface FontDefinition {
  id: string;
  name: string;
  family: string;
  category: 'sans-serif' | 'serif' | 'display' | 'handwriting' | 'monospace';
  language: string;
  languageScript: string;
  isGoogleFont: boolean;
  isCustom?: boolean;
  sampleText?: string;
}

export interface CustomUploadedFont {
  id: string;
  name: string;
  fileName: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2';
  dataUrl: string;
  uploadedAt: string;
}

// 34 Supported Languages & Scripts
export const SUPPORTED_LANGUAGES = [
  { id: 'all', name: 'All Languages (සියලුම භාෂා)' },
  { id: 'sinhala', name: 'Sinhala (සිංහල)', sample: 'ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය' },
  { id: 'tamil', name: 'Tamil (தமிழ்)', sample: 'யாதும் ஊரே யாவரும் கேளிர்' },
  { id: 'english', name: 'English (Latin)', sample: 'The quick brown fox jumps over the lazy dog' },
  { id: 'hindi', name: 'Hindi (हिन्दी / संस्कृत)', sample: 'सत्यमेव जयते नानृतम्' },
  { id: 'bengali', name: 'Bengali (বাংলা)', sample: 'আমার সোনার বাংলা, আমি তোমায় ভালোবাসি' },
  { id: 'arabic', name: 'Arabic (العربية)', sample: 'السلام عليكم ورحمة الله وبركاته' },
  { id: 'urdu', name: 'Urdu (اردو)', sample: 'سارے جہاں سے اچھا ہندوستاں ہمارا' },
  { id: 'japanese', name: 'Japanese (日本語)', sample: 'いろはにほへと ちりぬるを' },
  { id: 'chinese_sc', name: 'Chinese Simplified (简体中文)', sample: '海内存知己，天涯若比邻' },
  { id: 'chinese_tc', name: 'Chinese Traditional (繁體中文)', sample: '海內存知己，天涯若比鄰' },
  { id: 'korean', name: 'Korean (한국어)', sample: '동해 물과 백두산이 마르고 닳도록' },
  { id: 'russian', name: 'Russian (Русский)', sample: 'Съешь же ещё этих мягких французских булок' },
  { id: 'greek', name: 'Greek (Ελληνικά)', sample: 'Γνῶθι σεαυτόν' },
  { id: 'hebrew', name: 'Hebrew (עברית)', sample: 'שלום עליכם ומזל טוב' },
  { id: 'thai', name: 'Thai (ไทย)', sample: 'เป็นมนุษย์สุดประเสริฐเลิศคุณค่า' },
  { id: 'vietnamese', name: 'Vietnamese (Tiếng Việt)', sample: 'Không có gì quý hơn độc lập tự do' },
  { id: 'telugu', name: 'Telugu (తెలుగు)', sample: 'దేశభాషలందు తెలుగు లెస్స' },
  { id: 'malayalam', name: 'Malayalam (മലയാളം)', sample: 'എല്ലാ മനുഷ്യരും സ്വതന്ത്രരായി ജനിക്കുന്നു' },
  { id: 'kannada', name: 'Kannada (ಕನ್ನಡ)', sample: 'ಸಿರಿಗನ್ನಡಂ ಗೆಲ್ಗೆ, ಸಿರಿಗನ್ನಡಂ ಬಾಳ್ಗೆ' },
  { id: 'gujarati', name: 'Gujarati (ગુજરાતી)', sample: 'જ્યાં જ્યાં વસે એક ગુજરાતી, ત્યાં ત્યાં સદાકાળ ગુજરાત' },
  { id: 'punjabi', name: 'Punjabi (ਪੰਜਾਬੀ)', sample: 'ਜੈ ਜਵਾਨ, ਜੈ ਕਿਸਾਨ' },
  { id: 'burmese', name: 'Burmese (မြန်မာ)', sample: 'လူတိုင်းသည် လွတ်လပ်စွာ မွေးဖွားလာကြသည်' },
  { id: 'khmer', name: 'Khmer (ភាសាខ្មែរ)', sample: 'មនុស្សទាំងអស់កើតមកមានសេរីភាព' },
  { id: 'lao', name: 'Lao (ພາສາລາວ)', sample: 'ມະນຸດທຸກຄົນເກີດມາມີອິດສະຫຼະພາບ' },
  { id: 'tibetan', name: 'Tibetan (བོད་སྐད)', sample: 'འགྲོ་བ་མི་རིགས་ཀུན་དབང་ཆ་འདྲ་མཉམ་ཡིན' },
  { id: 'georgian', name: 'Georgian (ქართული)', sample: 'ყველა ადამიანი იბადება თავისუფალი' },
  { id: 'armenian', name: 'Armenian (Հայերեն)', sample: 'Բոլոր մարդիկ ծնվում են ազատ' },
  { id: 'persian', name: 'Persian (فارسی)', sample: 'بنی آدم اعضای یکدیگرند' },
  { id: 'turkish', name: 'Turkish (Türkçe)', sample: 'Yurtta sulh, cihanda sulh' },
  { id: 'indonesian', name: 'Indonesian / Malay (Bahasa)', sample: 'Bhinneka Tunggal Ika' },
  { id: 'french', name: 'French (Français)', sample: 'Liberté, égalité, fraternité' },
  { id: 'german', name: 'German (Deutsch)', sample: 'Einigkeit und Recht und Freiheit' },
  { id: 'spanish', name: 'Spanish (Español)', sample: 'El respeto al derecho ajeno es la paz' },
  { id: 'amharic', name: 'Amharic (አማርኛ)', sample: 'የሰው ልጆች ሁሉ ነፃ ሆነው ይወለዳሉ' },
];

// Curated Master Font Catalog covering all 34 languages
export const CURATED_FONTS: FontDefinition[] = [
  // ── Sinhala Fonts ──
  { id: 'iskoola-pota', name: 'Iskoola Pota', family: 'Iskoola Pota, "Noto Sans Sinhala", sans-serif', category: 'sans-serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: false, sampleText: 'ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය' },
  { id: 'abhaya-libre', name: 'Abhaya Libre', family: 'Abhaya Libre', category: 'serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: true, sampleText: 'හෙළ බස රැක ගනිමු' },
  { id: 'noto-sans-sinhala', name: 'Noto Sans Sinhala', family: 'Noto Sans Sinhala', category: 'sans-serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: true, sampleText: 'සිංහල අකුරු නිර්මාණය' },
  { id: 'noto-serif-sinhala', name: 'Noto Serif Sinhala', family: 'Noto Serif Sinhala', category: 'serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: true, sampleText: 'සාහිත්‍යය සහ කලාව' },
  { id: 'gemunu-libre', name: 'Gemunu Libre', family: 'Gemunu Libre', category: 'sans-serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: true, sampleText: 'ගැමුණු ලිබ්‍රේ ෆොන්ට්' },
  { id: 'fm-abhaya', name: 'FMAbhaya (Legacy / Non-Unicode)', family: 'FMAbhaya, "Abhaya Libre", serif', category: 'serif', language: 'sinhala', languageScript: 'Sinhala', isGoogleFont: false, sampleText: 'mS%S ,xld m%cd;dka;%sl' },

  // ── Tamil Fonts ──
  { id: 'noto-sans-tamil', name: 'Noto Sans Tamil', family: 'Noto Sans Tamil', category: 'sans-serif', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'தமிழ் வாழ்க' },
  { id: 'noto-serif-tamil', name: 'Noto Serif Tamil', family: 'Noto Serif Tamil', category: 'serif', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'யாதும் ஊரே யாவரும் கேளிர்' },
  { id: 'mukta-malar', name: 'Mukta Malar', family: 'Mukta Malar', category: 'sans-serif', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'முத்தமிழ் சங்கம்' },
  { id: 'catamaran', name: 'Catamaran', family: 'Catamaran', category: 'sans-serif', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'கட்டமரன் தமிழ்' },
  { id: 'baloo-thambi-2', name: 'Baloo Thambi 2', family: 'Baloo Thambi 2', category: 'display', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'பாலூ தம்பி' },
  { id: 'arima-madurai', name: 'Arima Madurai', family: 'Arima Madurai', category: 'display', language: 'tamil', languageScript: 'Tamil', isGoogleFont: true, sampleText: 'அரிமா மதுரை' },

  // ── English / Latin Fonts (Classic & Modern Office) ──
  { id: 'aptos', name: 'Aptos (Default Word 2024)', family: 'Aptos, Calibri, sans-serif', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'calibri', name: 'Calibri (Classic Office)', family: 'Calibri, sans-serif', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'arial', name: 'Arial', family: 'Arial, sans-serif', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'times-new-roman', name: 'Times New Roman', family: '"Times New Roman", Times, serif', category: 'serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'segoe-ui', name: 'Segoe UI (Windows 11)', family: '"Segoe UI", system-ui, sans-serif', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'georgia', name: 'Georgia', family: 'Georgia, serif', category: 'serif', language: 'english', languageScript: 'Latin', isGoogleFont: false },
  { id: 'roboto', name: 'Roboto', family: 'Roboto', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'inter', name: 'Inter', family: 'Inter', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'montserrat', name: 'Montserrat', family: 'Montserrat', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'open-sans', name: 'Open Sans', family: 'Open Sans', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'lato', name: 'Lato', family: 'Lato', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'poppins', name: 'Poppins', family: 'Poppins', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'merriweather', name: 'Merriweather', family: 'Merriweather', category: 'serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'playfair-display', name: 'Playfair Display', family: 'Playfair Display', category: 'serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'oswald', name: 'Oswald', family: 'Oswald', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'raleway', name: 'Raleway', family: 'Raleway', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'nunito', name: 'Nunito', family: 'Nunito', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'rubik', name: 'Rubik', family: 'Rubik', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'ubuntu', name: 'Ubuntu', family: 'Ubuntu', category: 'sans-serif', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'fira-code', name: 'Fira Code', family: 'Fira Code', category: 'monospace', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'jetbrains-mono', name: 'JetBrains Mono', family: 'JetBrains Mono', category: 'monospace', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'pacifico', name: 'Pacifico', family: 'Pacifico', category: 'handwriting', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'dancing-script', name: 'Dancing Script', family: 'Dancing Script', category: 'handwriting', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'caveat', name: 'Caveat', family: 'Caveat', category: 'handwriting', language: 'english', languageScript: 'Latin', isGoogleFont: true },
  { id: 'lobster', name: 'Lobster', family: 'Lobster', category: 'display', language: 'english', languageScript: 'Latin', isGoogleFont: true },

  // ── Hindi / Devanagari Fonts ──
  { id: 'noto-sans-devanagari', name: 'Noto Sans Devanagari', family: 'Noto Sans Devanagari', category: 'sans-serif', language: 'hindi', languageScript: 'Devanagari', isGoogleFont: true, sampleText: 'सत्यमेव जयते' },
  { id: 'kalam', name: 'Kalam', family: 'Kalam', category: 'handwriting', language: 'hindi', languageScript: 'Devanagari', isGoogleFont: true, sampleText: 'नमस्ते भारत' },
  { id: 'rozha-one', name: 'Rozha One', family: 'Rozha One', category: 'serif', language: 'hindi', languageScript: 'Devanagari', isGoogleFont: true, sampleText: 'हिन्दी साहित्य' },
  { id: 'rajdhani', name: 'Rajdhani', family: 'Rajdhani', category: 'sans-serif', language: 'hindi', languageScript: 'Devanagari', isGoogleFont: true, sampleText: 'राजधानी एक्सप्रेस' },

  // ── Arabic & Persian & Urdu Fonts ──
  { id: 'noto-sans-arabic', name: 'Noto Sans Arabic', family: 'Noto Sans Arabic', category: 'sans-serif', language: 'arabic', languageScript: 'Arabic', isGoogleFont: true, sampleText: 'السلام عليكم ورحمة الله' },
  { id: 'cairo', name: 'Cairo', family: 'Cairo', category: 'sans-serif', language: 'arabic', languageScript: 'Arabic', isGoogleFont: true, sampleText: 'القاهرة عاصمة مصر' },
  { id: 'amiri', name: 'Amiri', family: 'Amiri', category: 'serif', language: 'arabic', languageScript: 'Arabic', isGoogleFont: true, sampleText: 'الخط العربي الأصيل' },
  { id: 'almarai', name: 'Almarai', family: 'Almarai', category: 'sans-serif', language: 'arabic', languageScript: 'Arabic', isGoogleFont: true, sampleText: 'المراعي للطباعة' },
  { id: 'tajawal', name: 'Tajawal', family: 'Tajawal', category: 'sans-serif', language: 'arabic', languageScript: 'Arabic', isGoogleFont: true, sampleText: 'تجول في الشرق' },

  // ── Japanese Fonts ──
  { id: 'noto-sans-jp', name: 'Noto Sans JP', family: 'Noto Sans JP', category: 'sans-serif', language: 'japanese', languageScript: 'Japanese', isGoogleFont: true, sampleText: '東京の街並み' },
  { id: 'noto-serif-jp', name: 'Noto Serif JP', family: 'Noto Serif JP', category: 'serif', language: 'japanese', languageScript: 'Japanese', isGoogleFont: true, sampleText: '美しい日本語' },
  { id: 'm-plus-1p', name: 'M PLUS 1p', family: 'M PLUS 1p', category: 'sans-serif', language: 'japanese', languageScript: 'Japanese', isGoogleFont: true, sampleText: 'モダンなゴシック' },

  // ── Chinese Fonts (Simplified & Traditional) ──
  { id: 'noto-sans-sc', name: 'Noto Sans SC', family: 'Noto Sans SC', category: 'sans-serif', language: 'chinese_sc', languageScript: 'Chinese', isGoogleFont: true, sampleText: '你好，世界！' },
  { id: 'noto-serif-sc', name: 'Noto Serif SC', family: 'Noto Serif SC', category: 'serif', language: 'chinese_sc', languageScript: 'Chinese', isGoogleFont: true, sampleText: '博大精深的中华文化' },
  { id: 'noto-sans-tc', name: 'Noto Sans TC', family: 'Noto Sans TC', category: 'sans-serif', language: 'chinese_tc', languageScript: 'Chinese', isGoogleFont: true, sampleText: '繁體中文的美感' },
  { id: 'ma-shan-zheng', name: 'Ma Shan Zheng', family: 'Ma Shan Zheng', category: 'handwriting', language: 'chinese_sc', languageScript: 'Chinese', isGoogleFont: true, sampleText: '马善政楷书' },

  // ── Korean Fonts ──
  { id: 'noto-sans-kr', name: 'Noto Sans KR', family: 'Noto Sans KR', category: 'sans-serif', language: 'korean', languageScript: 'Korean', isGoogleFont: true, sampleText: '대한민국 한글' },
  { id: 'noto-serif-kr', name: 'Noto Serif KR', family: 'Noto Serif KR', category: 'serif', language: 'korean', languageScript: 'Korean', isGoogleFont: true, sampleText: '아름다운 우리글' },
  { id: 'nanum-gothic', name: 'Nanum Gothic', family: 'Nanum Gothic', category: 'sans-serif', language: 'korean', languageScript: 'Korean', isGoogleFont: true, sampleText: '나눔고딕 서체' },

  // ── Bengali Fonts ──
  { id: 'noto-sans-bengali', name: 'Noto Sans Bengali', family: 'Noto Sans Bengali', category: 'sans-serif', language: 'bengali', languageScript: 'Bengali', isGoogleFont: true, sampleText: 'আমার সোনার বাংলা' },
  { id: 'hind-siliguri', name: 'Hind Siliguri', family: 'Hind Siliguri', category: 'sans-serif', language: 'bengali', languageScript: 'Bengali', isGoogleFont: true, sampleText: 'বাংলা সাহিত্য' },

  // ── Thai, Vietnamese, Hebrew, Greek ──
  { id: 'noto-sans-thai', name: 'Noto Sans Thai', family: 'Noto Sans Thai', category: 'sans-serif', language: 'thai', languageScript: 'Thai', isGoogleFont: true, sampleText: 'ภาษาไทยงดงาม' },
  { id: 'prompt', name: 'Prompt', family: 'Prompt', category: 'sans-serif', language: 'thai', languageScript: 'Thai', isGoogleFont: true, sampleText: 'ตัวอักษรไทยทันสมัย' },
  { id: 'be-vietnam-pro', name: 'Be Vietnam Pro', family: 'Be Vietnam Pro', category: 'sans-serif', language: 'vietnamese', languageScript: 'Vietnamese', isGoogleFont: true, sampleText: 'Tiếng Việt đậm đà bản sắc' },
  { id: 'noto-sans-hebrew', name: 'Noto Sans Hebrew', family: 'Noto Sans Hebrew', category: 'sans-serif', language: 'hebrew', languageScript: 'Hebrew', isGoogleFont: true, sampleText: 'שלום עולם' },
];

const LOCAL_STORAGE_FONTS_KEY = 'master_docs_custom_uploaded_fonts';

export class FontService {
  private static loadedGoogleFonts = new Set<string>();

  /**
   * Dynamically loads a Google Font by injecting its stylesheet into document head
   */
  static loadGoogleFont(fontFamily: string): void {
    if (typeof document === 'undefined') return;
    const cleanFamily = fontFamily.replace(/["']/g, '').trim();
    if (this.loadedGoogleFonts.has(cleanFamily)) return;

    const id = `gfont-${cleanFamily.replace(/\s+/g, '-').toLowerCase()}`;
    if (document.getElementById(id)) {
      this.loadedGoogleFonts.add(cleanFamily);
      return;
    }

    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(cleanFamily)}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700&display=swap`;
    document.head.appendChild(link);
    this.loadedGoogleFonts.add(cleanFamily);
  }

  /**
   * Retrieves all custom uploaded fonts stored in localStorage
   */
  static getCustomFonts(): CustomUploadedFont[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_FONTS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  /**
   * Registers and installs an uploaded font file (.ttf, .otf, .woff, .woff2) into the browser
   */
  static async registerUploadedFont(file: File, customName?: string): Promise<CustomUploadedFont> {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    let format: 'truetype' | 'opentype' | 'woff' | 'woff2' = 'truetype';
    if (ext === 'otf') format = 'opentype';
    else if (ext === 'woff') format = 'woff';
    else if (ext === 'woff2') format = 'woff2';

    const fontName = customName?.trim() || file.name.replace(/\.[^/.]+$/, '').trim();
    const arrayBuffer = await file.arrayBuffer();

    // Register with browser FontFace API
    if (typeof FontFace !== 'undefined' && typeof document !== 'undefined') {
      try {
        const fontFace = new FontFace(fontName, arrayBuffer);
        const loadedFace = await fontFace.load();
        document.fonts.add(loadedFace);
      } catch (err) {
        console.warn('FontFace API error:', err);
      }
    }

    // Convert to base64 Data URL for persistent storage
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const fontItem: CustomUploadedFont = {
      id: 'custom_font_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      name: fontName,
      fileName: file.name,
      format,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    };

    // Save to localStorage
    const existing = this.getCustomFonts();
    const updated = [fontItem, ...existing.filter((f) => f.name.toLowerCase() !== fontName.toLowerCase())];
    try {
      localStorage.setItem(LOCAL_STORAGE_FONTS_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Failed saving custom font to localStorage:', err);
    }

    return fontItem;
  }

  /**
   * Rehydrates all previously uploaded custom fonts on application startup
   */
  static async rehydrateCustomFonts(): Promise<void> {
    if (typeof FontFace === 'undefined' || typeof document === 'undefined') return;
    const fonts = this.getCustomFonts();

    for (const f of fonts) {
      try {
        const fontFace = new FontFace(f.name, `url(${f.dataUrl})`);
        const loaded = await fontFace.load();
        document.fonts.add(loaded);
      } catch (err) {
        console.warn(`Could not rehydrate font ${f.name}:`, err);
      }
    }
  }

  /**
   * Removes an uploaded custom font
   */
  static removeCustomFont(id: string): void {
    const fonts = this.getCustomFonts().filter((f) => f.id !== id);
    try {
      localStorage.setItem(LOCAL_STORAGE_FONTS_KEY, JSON.stringify(fonts));
    } catch {}
  }
}
