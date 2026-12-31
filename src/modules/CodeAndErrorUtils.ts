import type { AndroidProjectFile, CodeReviewReport, CodeReviewCheck } from '../types';

export interface SimpleHindiError {
  titleHi: string;
  detailHi: string;
  suggestionHi: string;
}

/**
 * Translates technical network, API, permission, and syntax failures into clear,
 * everyday Hindi explanations with actionable recovery steps.
 */
export function explainErrorInSimpleHindi(rawError: string): SimpleHindiError {
  const msg = (rawError || '').trim();
  const lower = msg.toLowerCase();

  if (lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      titleHi: 'AI की उपयोग सीमा कुछ समय के लिए पूरी हो गई है',
      detailHi: 'बहुत सारे अनुरोध एक साथ जाने के कारण Gemini API ने अभी अस्थायी रोक लगाई है।',
      suggestionHi: '10–20 सेकंड रुकें और फिर Retry बटन दबाएं।',
    };
  }

  if (lower.includes('503') || lower.includes('overload') || lower.includes('unavailable')) {
    return {
      titleHi: 'AI सर्वर अभी व्यस्त है',
      detailHi: 'AI सेवा पर अभी अधिक ट्रैफिक है, इसलिए जवाब समय पर नहीं आ पाया।',
      suggestionHi: 'थोड़ी देर बाद दोबारा प्रयास (Retry) करें।',
    };
  }

  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('401') || lower.includes('403') || lower.includes('permission_denied')) {
    return {
      titleHi: 'Gemini API Key की समस्या है',
      detailHi: 'सर्वर पर सही Gemini API Key कॉन्फ़िगर नहीं है या अमान्य है।',
      suggestionHi: 'Guard टैब में जाकर "Test Gemini API Connection" चलाएं और API Key जांचें।',
    };
  }

  if (lower.includes('timeout') || lower.includes('timed out')) {
    return {
      titleHi: 'जवाब आने में बहुत समय लग गया',
      detailHi: 'आपका इंटरनेट धीमा है या AI कार्य निर्धारित समय में पूरा नहीं हो पाया।',
      suggestionHi: 'इंटरनेट जांचें, छोटा निर्देश दें और Retry दबाएं।',
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('offline') || lower.includes('econnrefused')) {
    return {
      titleHi: 'इंटरनेट या सर्वर कनेक्शन टूट गया',
      detailHi: 'JEBRA AI सर्वर से संपर्क नहीं हो पा रहा है।',
      suggestionHi: 'अपना Wi-Fi / मोबाइल डेटा जांचें और दोबारा कोशिश करें।',
    };
  }

  if (lower.includes('camera') || lower.includes('getusermedia')) {
    return {
      titleHi: 'कैमरा शुरू नहीं हो सका',
      detailHi: 'ब्राउज़र ने कैमरा अनुमति नहीं दी या कैमरा किसी दूसरे ऐप में चल रहा है।',
      suggestionHi: 'ब्राउज़र के एड्रेस बार में Camera Permission Allow करें और Guard टैब में Camera नीति चालू रखें।',
    };
  }

  if (lower.includes('getdisplaymedia') || lower.includes('screen share') || lower.includes('screen capture')) {
    return {
      titleHi: 'लाइव स्क्रीन शेयर उपलब्ध नहीं है',
      detailHi: 'आपने स्क्रीन शेयर रद्द की या आपके मोबाइल ब्राउज़र में लाइव स्क्रीन शेयर समर्थित नहीं है।',
      suggestionHi: 'Vision टैब में "Upload Screenshot" बटन से किसी भी स्क्रीन का फोटो अपलोड करके तुरंत विश्लेषण कराएं।',
    };
  }

  if (lower.includes('microphone') || lower.includes('speech') || lower.includes('audio')) {
    return {
      titleHi: 'माइक्रोफोन या वॉइस सेवा काम नहीं कर रही',
      detailHi: 'माइक्रोफोन अनुमति बंद है या ब्राउज़र की स्पीच पहचान उपलब्ध नहीं है।',
      suggestionHi: 'माइक्रोफोन की अनुमति Allow करें, या नीचे दिए टेक्स्ट बॉक्स में लिखकर निर्देश दें।',
    };
  }

  if (lower.includes('mobile control') || lower.includes('security guard')) {
    return {
      titleHi: 'सुरक्षा नियम ने यह कार्य रोका',
      detailHi: 'Guard टैब में इस फीचर की अनुमति बंद की गई है।',
      suggestionHi: 'यदि आप यह कार्य चलाना चाहते हैं, तो Guard टैब में संबंधित अनुमति चालू करें।',
    };
  }

  if (lower.includes('syntax') || lower.includes('json') || lower.includes('invalid')) {
    return {
      titleHi: 'कोड या डेटा प्रारूप में त्रुटि मिली',
      detailHi: 'तैयार हुए उत्तर या कोड में सिंटैक्स की गलती पाई गई है।',
      suggestionHi: 'Build टैब में Code Review देखें या दोबारा Generate करें।',
    };
  }

  return {
    titleHi: 'कार्य पूरा करने में तकनीकी समस्या आई',
    detailHi: msg || 'अज्ञात तकनीकी त्रुटि हुई।',
    suggestionHi: 'कृपया निर्देश सरल शब्दों में लिखकर Retry बटन दबाएं।',
  };
}

function stripCommentsAndStrings(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1/g, '""');
}

function checkBalancedDelimiters(code: string): { balanced: boolean; detail: string } {
  const cleaned = stripCommentsAndStrings(code);
  let curly = 0;
  let paren = 0;
  for (const ch of cleaned) {
    if (ch === '{') curly++;
    else if (ch === '}') curly--;
    else if (ch === '(') paren++;
    else if (ch === ')') paren--;
    if (curly < 0 || paren < 0) {
      return { balanced: false, detail: 'Unexpected closing bracket/brace detected.' };
    }
  }
  if (curly !== 0) {
    return { balanced: false, detail: `Unbalanced curly braces (delta: ${curly}).` };
  }
  if (paren !== 0) {
    return { balanced: false, detail: `Unbalanced parentheses (delta: ${paren}).` };
  }
  return { balanced: true, detail: 'Curly braces & parentheses balanced.' };
}

function detectRequiredServices(sourceText: string, isAndroid: boolean): string[] {
  const lower = sourceText.toLowerCase();
  const notices: string[] = [];

  if (lower.includes('maps.googleapis.com') || lower.includes('googlemaps') || lower.includes('play-services-maps')) {
    notices.push('Google Maps API Key (Paid / Billing-enabled GCP project required for live map tiles).');
  }
  if (lower.includes('firebase') || lower.includes('firestore') || lower.includes('google-services.json')) {
    notices.push('Firebase Project Config / Auth Keys (Free Spark tier available; Blaze pay-as-you-go for Cloud Functions).');
  }
  if (lower.includes('stripe') || lower.includes('razorpay') || lower.includes('pay.google') || lower.includes('billing')) {
    notices.push('Payment Gateway / Play Billing Keys (Live merchant account & server-side secret key required).');
  }
  if (lower.includes('generativelanguage.googleapis.com') || lower.includes('gemini')) {
    notices.push('Gemini API Key (Must run via secure backend proxy like /api/*, never expose key in frontend HTML).');
  }
  if (lower.includes('api.openai.com') || lower.includes('openai')) {
    notices.push('OpenAI Paid API Key (Must be routed through a private backend server).');
  }

  if (isAndroid) {
    notices.push('Android Studio + Android SDK & Gradle JDK required locally/CI to compile source files into an installable .APK.');
  }

  if (notices.length === 0) {
    notices.push(
      isAndroid
        ? 'No paid external API keys required — pure offline Jetpack Compose UI.'
        : 'No paid external API keys required — runs directly in any modern browser.'
    );
  }
  return notices;
}

/**
 * Performs static HTML structure checks, inline <script> JS syntax parsing,
 * accessibility checks, and third-party API / paid service detection.
 */
export function reviewWebsiteCode(htmlCode: string): CodeReviewReport {
  const checks: CodeReviewCheck[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const code = htmlCode || '';

  const hasRoot = /<!doctype/i.test(code) && /<html[\s>]/i.test(code) && /<body[\s>]/i.test(code);
  checks.push({
    name: 'HTML5 Document Structure',
    passed: hasRoot && code.trim().length >= 40,
    detail: hasRoot ? 'Valid DOCTYPE, <html>, and <body> present.' : 'Missing DOCTYPE, <html>, or <body> tag.',
  });
  if (!hasRoot || code.trim().length < 40) {
    errors.push('Missing root HTML5 DOCTYPE / <html> / <body> structure.');
  }

  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(code);
  checks.push({
    name: 'Mobile Responsive Viewport',
    passed: hasViewport,
    detail: hasViewport ? 'Viewport meta tag configured.' : 'Missing <meta name="viewport"> for Android mobile screens.',
  });
  if (!hasViewport) {
    warnings.push('Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> for mobile scaling.');
  }

  const openScripts = (code.match(/<script\b/gi) || []).length;
  const closeScripts = (code.match(/<\/script>/gi) || []).length;
  const openStyles = (code.match(/<style\b/gi) || []).length;
  const closeStyles = (code.match(/<\/style>/gi) || []).length;
  const tagsBalanced = openScripts === closeScripts && openStyles === closeStyles;
  checks.push({
    name: 'Balanced <script> & <style> Tags',
    passed: tagsBalanced,
    detail: tagsBalanced
      ? `${openScripts} script(s) & ${openStyles} style block(s) properly closed.`
      : `Unclosed tag count mismatch (scripts ${openScripts}/${closeScripts}, styles ${openStyles}/${closeStyles}).`,
  });
  if (!tagsBalanced) {
    errors.push('Unclosed <script> or <style> tag detected.');
  }

  // Real JS syntax check on inline <script> blocks using Function parser (never executes code)
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let scriptIndex = 0;
  let jsSyntaxOk = true;
  let jsDetail = 'No inline JavaScript syntax errors.';
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(code)) !== null) {
    scriptIndex++;
    const body = match[1].trim();
    if (!body) continue;
    try {
      // Skip module import syntax from Function parser unless stripped
      const parseTarget = /\b(import|export)\b/.test(body)
        ? body.replace(/^\s*import\s+[^;]+;?/gm, '').replace(/^\s*export\s+/gm, '')
        : body;
      new Function(parseTarget);
    } catch (err) {
      jsSyntaxOk = false;
      const errMsg = err instanceof Error ? err.message : String(err);
      jsDetail = `Inline <script> #${scriptIndex} syntax error: ${errMsg}`;
      errors.push(jsDetail);
      break;
    }
  }
  checks.push({
    name: 'JavaScript Syntax Parse',
    passed: jsSyntaxOk,
    detail: scriptIndex === 0 ? 'Static HTML/CSS page (no inline JS).' : jsDetail,
  });

  const missingAlt = /<img\b(?![^>]*\balt=)[^>]*>/i.test(code);
  if (missingAlt) {
    warnings.push('One or more <img> tags are missing an accessibility alt attribute.');
  }

  const requiredApisOrServices = detectRequiredServices(code, false);

  return {
    passed: errors.length === 0,
    checkedAt: new Date().toISOString(),
    summaryHi:
      errors.length === 0
        ? `कोड जांच सफल: ${checks.filter((c) => c.passed).length}/${checks.length} परीक्षण पास हुए।`
        : `कोड में ${errors.length} त्रुटि(याँ) मिलीं — नीचे सुधार देखें।`,
    summaryEn:
      errors.length === 0
        ? `Code review passed (${checks.filter((c) => c.passed).length}/${checks.length} checks).`
        : `Detected ${errors.length} error(s) in generated website code.`,
    checks,
    errors,
    warnings,
    requiredApisOrServices,
  };
}

/**
 * Performs static verification across generated Android Kotlin + Compose project files,
 * checking required entry files, balanced braces, and external SDK/API dependencies.
 */
export function reviewAndroidProject(
  files: AndroidProjectFile[],
  _appName: string
): CodeReviewReport {
  const checks: CodeReviewCheck[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  const paths = files.map((f) => f.path.toLowerCase());
  const hasMain = paths.some((p) => p.endsWith('mainactivity.kt'));
  const hasManifest = paths.some((p) => p.endsWith('androidmanifest.xml'));
  const hasGradle = paths.some((p) => p.includes('build.gradle'));

  checks.push({
    name: 'Android Entry & Manifest Files',
    passed: hasMain && hasManifest,
    detail:
      hasMain && hasManifest
        ? 'MainActivity.kt and AndroidManifest.xml present.'
        : 'Missing MainActivity.kt or AndroidManifest.xml.',
  });
  if (!hasMain || !hasManifest) {
    errors.push('Incomplete Android structure: MainActivity.kt or AndroidManifest.xml missing.');
  }

  checks.push({
    name: 'Gradle Build Configuration',
    passed: hasGradle,
    detail: hasGradle ? 'Gradle script included.' : 'build.gradle(.kts) file missing.',
  });
  if (!hasGradle) {
    warnings.push('No build.gradle.kts found; Gradle configuration needed before APK build.');
  }

  const ktFiles = files.filter((f) => f.path.toLowerCase().endsWith('.kt'));
  let kotlinSyntaxOk = ktFiles.length > 0;
  let kotlinDetail = ktFiles.length > 0 ? `${ktFiles.length} Kotlin file(s) passed delimiter check.` : 'No Kotlin files found.';
  for (const kf of ktFiles) {
    const res = checkBalancedDelimiters(kf.content);
    if (!res.balanced) {
      kotlinSyntaxOk = false;
      kotlinDetail = `${kf.path}: ${res.detail}`;
      errors.push(kotlinDetail);
      break;
    }
  }
  checks.push({
    name: 'Kotlin Syntax & Braces Check',
    passed: kotlinSyntaxOk,
    detail: kotlinDetail,
  });

  const combinedSource = files.map((f) => f.content).join('\n');
  const hasCompose = /@Composable|setContent/i.test(combinedSource);
  checks.push({
    name: 'Jetpack Compose UI Entry',
    passed: hasCompose,
    detail: hasCompose ? 'Compose @Composable / setContent found.' : 'No Compose UI entry detected.',
  });
  if (!hasCompose) {
    warnings.push('Expected @Composable or setContent UI entry in Kotlin files.');
  }

  const requiredApisOrServices = detectRequiredServices(combinedSource, true);

  return {
    passed: errors.length === 0,
    checkedAt: new Date().toISOString(),
    summaryHi:
      errors.length === 0
        ? `Android प्रोजेक्ट जांच सफल: ${checks.filter((c) => c.passed).length}/${checks.length} परीक्षण पास।`
        : `Android प्रोजेक्ट में ${errors.length} समस्या मिली।`,
    summaryEn:
      errors.length === 0
        ? `Android project review passed (${checks.filter((c) => c.passed).length}/${checks.length} checks).`
        : `Detected ${errors.length} error(s) in generated Android code.`,
    checks,
    errors,
    warnings,
    requiredApisOrServices,
  };
}
