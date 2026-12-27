'use strict';

const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
// Open CORS, and no frame-blocking headers: the game is embedded in an iframe on another site.
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 1e4 });
app.disable('x-powered-by');

app.use(express.static(path.join(__dirname, 'public')));
// index.html belongs in public/, and is also found next to server.js if it was uploaded there.
const INDEX = [path.join(__dirname, 'public', 'index.html'), path.join(__dirname, 'index.html')];
app.get(['/', '/index.html'], (req, res) => {
  const file = INDEX.find((f) => fs.existsSync(f));
  if (!file) return res.status(500).send('index.html is missing');
  res.sendFile(file);
});

/* ------------------------------------------------------------------ settings */

// TIME_SCALE is for automated tests only. Leave it unset in production.
const SCALE = Number(process.env.TIME_SCALE) || 1;
const T = {
  reveal: 5000,
  turn: 30000,
  voting: 10000,
  results: 9000,
  guess: 10000,
  verdict: 6000,
  chat: 30000,
};
const ROUNDS = 3;
const MAX_BLOCKED_TRIES = 3; // stops the impostor from probing for the secret word
const MAX_ROOMS = 500;
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 8;
const DIFFICULTIES = ['easy', 'medium', 'hard'];

/* ------------------------------------------------------------------ word bank
   Line format:  word | forbidden roots | clues (ordered from obvious to subtle)
   Each category also has broad clues that fit many of its words.             */

const BANK = { easy: [], medium: [], hard: [] };

function category(level, id, broad, text) {
  const broadList = broad.split(';');
  for (const line of text.trim().split('\n')) {
    const [word, roots, clues] = line.trim().split('|');
    BANK[level].push({
      word,
      roots: [word, ...roots.split(',').filter(Boolean)],
      clues: clues.split(';'),
      cat: id,
      broad: broadList,
    });
  }
}

/* ---------- easy (40) ---------- */

category('easy', 'animals', 'חיה;יצור;טבע;עיניים;זנב;ילדים;אוכל;תנועה;בעלים;גוף', `
כלב|כלבים,כלבה,כלבלב|נביחה;נאמנות;רצועה;עצם;שמירה;מלונה;ליקוק;רקסי
חתול|חתולים,חתלתול|מיאו;שפם;גרגור;חלב;עכברים;ציפורניים;מיצי;ליטוף
פיל|פילים,פילון|חדק;ענק;אפור;שנהב;זיכרון;אפריקה;כבדות;דמבו
אריה|אריות,לביאה|רעמה;שאגה;מלך;טורף;סוואנה;ירושלים;מזל;גאווה
סוס|סוסים,סוסה|רכיבה;פרסה;אורווה;דהירה;אוכף;צהלה;כרכרה;פרש
דג|דגים,דגה,דייג|סנפירים;קשקשים;זימים;אקווריום;שחייה;חכה;שתקן;מים
ארנב|ארנבים,ארנבת,ארנבון|אוזניים;גזר;קפיצה;פרווה;כובע;מחילה;פסחא;זריזות
דבורה|דבורים,דבור|דבש;עוקץ;כוורת;פסים;זמזום;צוף;מלכה;האבקה
`);

category('easy', 'food', 'טעים;מטבח;סופר;צלחת;אכילה;טעם;קנייה;שולחן;רעב;מתכון', `
תפוח|תפוחים|פרי;עץ;דבש;חמוץ;ניוטון;גרעין;חוה;אדום
בננה|בננות|צהוב;קוף;קליפה;מעוקל;אשכול;אשלגן;החלקה;טרופי
לחם|לחמים,לחמניה,לחמנייה|פרוסה;מאפייה;קמח;תנור;כריך;שמרים;קרום;המוציא
גבינה|גבינות,גבינת|חלב;עכבר;חורים;צהובה;פיצה;עזים;מגרדת;צרפת
פיצה|פיצות,פיצריה|איטליה;משולש;בצק;שליח;קרטון;רוטב;זיתים;תוספות
גלידה|גלידות,גלידריה|קר;גביע;קיץ;ליקוק;וניל;מקפיא;נמס;כדורים
שוקולד|שוקולדים|קקאו;חום;מריר;קוביות;פרלינים;מתוק;שוויץ;מתנה
אבטיח|אבטיחים|קיץ;גרעינים;בולגרית;ירוק;עסיסי;כבד;דפיקה;פלח
`);

category('easy', 'home', 'בית;חפץ;שימושי;חנות;חדר;מגע;רהיט;יומיום;משפחה;צבעים', `
כיסא|כיסאות,כסא,כסאות|ישיבה;משענת;רגליים;כיתה;שרפרף;ריפוד;מושב;נדנוד
שולחן|שולחנות,שלחן|ארוחה;מפה;מגירה;משרד;עבודה;ערוך;משטח;פינג
מיטה|מיטות|שינה;מזרן;שמיכה;לילה;חלומות;קומותיים;סדין;תנומה
מפתח|מפתחות|מנעול;דלת;צרור;פתיחה;כיס;אובדן;נעילה;מחזיק
מקרר|מקררים,קירור|קור;מגנטים;מזון;חשמל;מקפיא;טריות;זמזום;מדפים
טלפון|טלפונים,פלאפון,טלפן|שיחה;צלצול;מסך;מטען;הודעות;חיוג;נייד;אפליקציות
שעון|שעונים,שעה,שעות|זמן;מחוגים;תקתוק;יד;מעורר;דקות;שוויץ;איחור
מראה|מראות,מראת|השתקפות;זכוכית;אמבטיה;איפור;דמות;ניפוץ;מלכה;ליטוש
ספר|ספרים,ספריה,ספרות|דפים;קריאה;כריכה;ידע;מדף;עלילה;פרקים;סימנייה
מטריה|מטריות,מטרייה|גשם;ידית;חורף;שמשייה;בד;רוח;פתיחה;יובש
`);

category('easy', 'places', 'מקום;ביקור;בילוי;אנשים;משפחה;טיול;חופש;תמונות;כניסה;שבת', `
ים|ימים,ימי|גלים;חוף;מלח;מציל;חול;כחול;שונית;אופק
יער|יערות,ייעור|אורנים;צל;שבילים;זאב;ירוק;חורש;כיפה;פטריות
סופרמרקט|סופר,מרקט|עגלה;קופה;מדפים;קניות;מבצעים;שקיות;מעברים;קבלה
קולנוע|קולנועי|סרט;פופקורן;חושך;כרטיס;מקרן;אולם;טריילר;הקרנה
בריכה|בריכות,בריכת|שחייה;כלור;קפיצה;מסלולים;מצוף;כובע;שכשוך;מלתחות
פארק|פארקים|דשא;נדנדות;פיקניק;ספסל;מגלשה;עצים;הליכה;ריאה
`);

category('easy', 'nature', 'טבע;בחוץ;שמיים;עולם;ציור;נוף;עונה;מרחק;אוויר;סביבה', `
שמש|שמשות,שמשי|חום;זריחה;קרניים;צהוב;שקיעה;כוויה;משקפיים;כוכב
ירח|ירחים,ירחי|לילה;לבנה;סהר;אסטרונאוט;גאות;מכתשים;חרמש;אפולו
גשם|גשמים,גשום|טיפות;חורף;שלולית;מגפיים;עננים;כנרת;מעיל;רטיבות
שלג|שלגים,מושלג|לבן;חרמון;פתיתים;מגלשיים;קרירות;איגלו;בובה;כפור
פרח|פרחים,פריחה,פורח|כותרת;זר;ניחוח;אביב;אגרטל;גינה;ורד;עציץ
עץ|עצים,עצי|גזע;ענפים;עלים;שורשים;קן;שבט;פרי;נגר
מטוס|מטוסים,טיסה,טייס|כנפיים;המראה;נחיתה;דיילת;שדה;נתבג;גובה;סילון
אופניים|אופנים,אופנוע|דוושות;כידון;קסדה;שרשרת;פעמון;גלגלים;רכיבה;שביל
`);

/* ---------- medium (40) ---------- */

category('medium', 'jobs', 'מקצוע;עבודה;שכר;הכשרה;ניסיון;אחריות;אדם;שירות;מדים;קריירה', `
טייס|טייסים,טיסה,מטוס|קוקפיט;המראה;שמיים;מגדל;דרגות;סימולטור;נוסעים;נחיתה
כבאי|כבאים,כיבוי,מכבה|להבות;צינור;קסדה;סירנה;חילוץ;עשן;סולם;אדום
שופט|שופטים,שפיטה,משפט|פטיש;גלימה;פסק;אולם;מגרש;משרוקית;צדק;הכרעה
קוסם|קוסמים,קסם,קסמים|שרביט;כובע;אשליה;קלפים;העלמה;ארנב;גלימה;להטוט
דייג|דייגים,דיג,דגים|חכה;רשת;פיתיון;סירה;שלל;סבלנות;קרס;נמל
אדריכל|אדריכלים,אדריכלות|שרטוט;תכנון;מבנים;מודל;חזית;קבלן;חלל;עיצוב
בלש|בלשים,בילוש,בולשת|תעלומה;רמזים;עקבות;חקירה;שרלוק;מעקב;חשודים;מקטרת
נגר|נגרים,נגרות,נגריה|מסור;עץ;נסורת;רהיטים;דבק;מקצעת;ארונות;אורן
`);

category('medium', 'objects', 'כלי;חפץ;שימוש;מתכת;ארון;המצאה;אחיזה;מטרה;צורה;חנות', `
מצפן|מצפנים|צפון;מחט;ניווט;כיוון;דרום;שושנה;מגנטיות;מטיילים
משקפת|משקפות,משקפיים,שקוף|עדשות;תצפית;ציפורים;מרחוק;הגדלה;צייד;אופק;עיניים
סולם|סולמות,סולמי|שלבים;טיפוס;גובה;מחסן;גג;מוזיקה;יעקב;צבע
מזוודה|מזוודות,מזווד|אריזה;גלגלים;חופשה;מסוע;ידית;רוכסן;בגדים;נתבג
פנס|פנסים,פנסי|אלומה;סוללות;חושך;תאורה;הפסקה;רחוב;סנוור;לילה
עוגן|עוגנים,עגינה,עוגני|ספינה;שרשרת;כובד;נמל;קעקוע;מלחים;יציבות;קרקעית
נר|נרות,נרונים|שעווה;להבה;פתיל;שבת;עוגה;חנוכה;משאלה;נטיפים
פעמון|פעמונים,פעמוני|צלצול;ענבל;כנסייה;ברונזה;עדר;דינדון;מגדל;חתולים
מגנט|מגנטים,מגנטי|משיכה;ברזל;קטבים;מקרר;מזכרת;דחייה;מתכת;פרסה
כספת|כספות,כסף,כספים|קוד;פלדה;תכשיטים;פריצה;בנק;סודיות;נעילה;מסתור
`);

category('medium', 'places', 'מקום;אתר;ביקור;תיירות;אווירה;כללים;מפה;טיול;מבנה;נסיעה', `
מוזיאון|מוזיאונים,מוזאון|תערוכה;מוצגים;אוצר;עתיקות;ציורים;פסלים;מדריך;שקט
מדבר|מדברי,מדבריות|חולות;גמל;יובש;צמא;נווה;דיונות;נגב;שממה
מערה|מערות,מערת|עטלפים;חושך;סלע;הד;קדמון;לחות;נקיק;אוצר
שוק|שווקים,שוקי|דוכנים;תבלינים;מיקוח;רוכלים;צעקות;בסטה;ירקות;יהודה
ספריה|ספרייה,ספר,ספרים,ספרן|שקט;מדפים;השאלה;מנוי;קטלוג;קריאה;איחור;כרכים
קרקס|קרקסים,ליצן|אוהל;לוליין;אקרובט;להטוטן;זירה;טרפז;מאלף;נדודים
טירה|טירות,טיר|אביר;חומות;תעלה;נסיכה;צריח;מבצר;אצולה;רפאים
מגדלור|מגדל,מגדלים,אור,מגדלורים|ספינות;צוק;אלומה;חוף;איתות;שרטון;בדידות;לוליין
`);

category('medium', 'nature', 'טבע;תופעה;מדע;צילום;נדירות;סכנה;צפייה;מחקר;עולם;יופי', `
ברק|ברקים,מבריק|רעם;הבזק;חשמל;סערה;זיגזג;מהירות;פריקה;כליא
כריש|כרישים,כרישי|סנפיר;שיניים;לסתות;דם;טורף;אוקיינוס;ימי;אימה
ינשוף|ינשופים,ינשוף|חוכמה;לילה;עיניים;נוצות;קריאה;עכברים;דורס;משקפיים
עקרב|עקרבים,עקרבי|עוקץ;ארס;צבתות;אבן;מזל;זנב;מדבר;סגול
זיקית|זיקיות,זיקית|הסוואה;צבעים;לשון;זנב;לטאה;החלפה;עיניים;איטיות
קקטוס|קקטוסים|קוצים;עציץ;יובש;צבר;דקירה;אגירה;מקסיקו;השקיה
פינגווין|פינגוין,פינגווינים|קרח;קוטב;חליפה;התנדנדות;צלילה;מושבה;ביצה;אנטארקטיקה
עטלף|עטלפים,עטלפי|הפוך;הד;ערפד;לילה;מערה;כנפיים;יונק;סונאר
`);

category('medium', 'culture', 'בילוי;פנאי;כישרון;הנאה;תחביב;קהל;אירוע;תרבות;לימוד;חוויה', `
שחמט|שח,שחמטאי|מלכה;פרש;לוח;מט;צריח;רגלי;אסטרטגיה;רץ
גיטרה|גיטרות,גיטריסט|מיתרים;פריטה;אקורדים;מדורה;מפרט;רוק;מגבר;צוואר
תיאטרון|תאטרון,תיאטרלי|במה;מסך;שחקנים;הצגה;תפאורה;חזרות;מחיאות;מחזה
חתונה|חתונות,חתן,מתחתנים|חופה;טבעת;כלה;אולם;קידושין;ריקודים;מעטפה;כוס
צילום|צלם,מצלמה,צילומים,תמונה|עדשה;פלאש;אלבום;זווית;חיוך;תריס;פילם;סלפי
פאזל|פאזלים,פזל|חלקים;הרכבה;קופסה;פינות;סבלנות;חסר;שלמות;קרטון
`);

/* ---------- hard (40) ---------- */

category('hard', 'ideas', 'מושג;מופשט;פילוסופיה;חשיבה;ויכוח;הגדרה;הרצאה;תיאוריה;שפה;אקדמיה', `
פרדוקס|פרדוקסלי,פרדוקסים|סתירה;לולאה;שקרן;זנון;היגיון;אבסורד;מעגליות;חידה
אירוניה|אירוני,אירוניות|היפוך;גיחוך;לגלוג;גורל;סאטירה;עקיצה;פער;סרקזם
מטאפורה|מטפורה,מטאפורי,מטפורי|דימוי;השאלה;שירה;משל;ציוריות;סמליות;ביטוי;העברה
אוטופיה|אוטופי,אוטופיות|מושלמות;חזון;אידיאל;דיסטופיה;חלום;הרמוניה;מורוס;דמיון
אנרכיה|אנרכיסט,אנרכיזם|תוהו;כאוס;הפקרות;מרד;שלטון;חוקים;בלגן;מהומה
אבולוציה|אבולוציוני,התפתחות|דרווין;ברירה;מוטציה;הסתגלות;קופים;דורות;מינים;הישרדות
דילמה|דילמות|לבטים;התלבטות;ברירה;קרניים;אסיר;מוסר;צומת;קרון
אנכרוניזם|אנכרוניסטי,כרונולוגי|תקופה;טעות;מיושן;היסטוריה;בלבול;תפאורה;עידן;אבירים
`);

category('hard', 'mind', 'רגש;נפש;תחושה;פסיכולוגיה;מצב;פנימיות;אופי;התנהגות;תודעה;לב', `
נוסטלגיה|נוסטלגי,געגוע,געגועים|עבר;כמיהה;ילדות;אלבומים;פעם;רטרו;זיכרונות;ערגה
אמפתיה|אמפתי,אמפטיה|הזדהות;חמלה;הקשבה;זולת;נעליים;רגישות;הבנה;מטפל
מלנכוליה|מלנכולי,מלנכוליות|עצבות;דכדוך;מרה;אפרוריות;תוגה;משוררים;יגון;סתיו
אפתיה|אפתי,אדישות,אדיש|קהות;שוויון;ריקנות;חידלון;כבוי;ניתוק;פסיביות;משיכה
אופוריה|אופורי,אופורית|התרוממות;שכרון;אקסטזה;עילוי;זכייה;ריחוף;פסגה;אדרנלין
אינטואיציה|אינטואיטיבי|בטן;ניחוש;חוש;הבזק;תחושה;הנחה;שישי;מיידיות
ציניות|ציני,ציניקן|לגלוג;ספקנות;עוקצנות;חשדנות;פקפוק;דיוגנס;זלזול;אינטרסים
`);

category('hard', 'instruments', 'מתקן;מכשיר;עיקרון;דיוק;המצאה;מדע;חלקים;מלאכה;מעבדה;עתיקות', `
מטוטלת|מטוטלות,טלטול,מיטלטל|תנודה;היפנוזה;פוקו;משקולת;קצב;חוט;נדנוד;גלילאו
קליידוסקופ|קלידוסקופ,קליידוסקופי|סימטריה;מראות;צבעוניות;שברים;סיבוב;הצצה;דוגמאות;שפופרת
פריסקופ|פריסקופים|צוללת;תצפית;מראות;עקיפה;חפירה;הצצה;זווית;מעומק
סייסמוגרף|סיסמוגרף,סייסמי|רעידות;ריכטר;תנודות;גיאולוגיה;עוצמה;רישום;שבר;מוקד
ברומטר|ברומטרים,ברומטרי|לחץ;כספית;סערה;תחזית;אוויר;מדידה;אקלים;טוריצלי
אסטרולב|אסטרולבים|כוכבים;ניווט;פליז;אסטרונומיה;דיסקית;מלחים;ביניים;שמיים
מנסרה|מנסרות,מנסר|קשת;שבירה;ניוטון;משולש;ספקטרום;זכוכית;גיאומטריה;אלומה
סדן|סדנים|נפח;פטיש;ברזל;ניצוצות;חישול;אוזן;נפחייה;כובד
`);

category('hard', 'phenomena', 'תופעה;מדע;טבע;הסבר;צפייה;מחקר;תנאים;פיזיקה;גלים;פלא', `
תהודה|תהודות,הדהוד,מהדהד|תדר;הד;עוצמה;גשר;צליל;ניפוץ;רטט;הגברה
אדווה|אדוה,אדוות|אגם;עיגולים;רטט;בריזה;קמט;התפשטות;טבעות;חלוק
גייזר|גייזרים|איסלנד;סילון;אדים;רתיחה;התפרצות;געשי;גופרית;קילוח
נטיף|נטיפים,נוטף,נטפים|מערה;זקיף;טפטוף;גירני;שורק;תקרה;משקעים;איטיות
תעתוע|תעתועים,מתעתע,התעתעות|אשליה;חיזיון;הטעיה;חושים;מדבר;שולל;דמדומים;עיניים
סימביוזה|סימביוטי|שיתוף;הדדיות;חזזית;ליצנון;תלות;שושנה;טפילות;רווח
`);

category('hard', 'society', 'חברה;ציבור;חדשות;מדינה;חוק;מבוגרים;עיתון;מחלוקת;כוח;דיון', `
אינפלציה|אינפלציוני,אינפלצית|מחירים;התייקרות;ריבית;מדד;פיחות;שקל;יוקר;כלכלה
מונופול|מונופולים,מונופוליסט|בלעדיות;תחרות;שליטה;תאגיד;רחובות;יחיד;שוק;הגבלים
אמברגו|אמברגואים|חרם;איסור;סחר;נפט;סנקציה;הסגר;משלוחים;דיפלומטיה
חנינה|חנינות,חנון,חון|נשיא;אסיר;מחילה;שחרור;ענישה;רחמים;בקשה;קלון
אליבי|אליביי|חשוד;עדות;היעדרות;חקירה;אשמה;הוכחה;משטרה;כיסוי
פלגיאט|פלגיאטור,העתקה|גניבה;קרדיט;עבודה;מקוריות;ציטוט;זיוף;אקדמיה;מחבר
`);

category('hard', 'things', 'דבר;היסטוריה;עתיקות;אגדה;שימוש;חומר;אספנים;מסורת;סיפור;צורה', `
גלעד|גלעדים,אנדרטה,מצבה|אבנים;ערימה;עדות;ברית;זיכרון;ציון;הנצחה;לבן
קמע|קמעות,קמיע|מזל;חמסה;תליון;הגנה;שרשרת;קלף;סגולה;טלסמן
מרזב|מרזבים,זרבובית|גג;ניקוז;צינור;גשם;סתימה;עלים;טפטוף;שיפוע
פיגום|פיגומים,פיגומי|שיפוץ;בניין;פועלים;קרשים;חזית;גובה;זמניות;צינורות
צופן|צופנים,הצפנה,מצפין,צפנים|סודיות;פענוח;אניגמה;מרגלים;כתב;קוד;סתרים;מפתח
`);

// Clues so general that they fit almost anything (used by weak impostor bots).
const VAGUE = [
  'מוכר', 'תלוי', 'סוגים', 'שמועה', 'מסובך', 'מעניין', 'אהוב', 'מפגש',
  'יחסי', 'חיים', 'בולט', 'ידוע', 'מיוחד', 'זהירות', 'תזכורת', 'נפוץ',
];
// Spare single words, used only when a clue pool runs out.
const FILLERS = ['קשור', 'מחשבה', 'משמעות', 'כוונה', 'אפשרי', 'ברור', 'רחב', 'כידוע', 'בערך', 'בהחלט'];

/* A clue or a guess is exactly one word written in Hebrew letters. Returns the warning, or null. */
function wordFormatError(raw) {
  const text = String(raw ?? '').trim();
  if (/\s/.test(text)) return 'מילה אחת בלבד';
  if (!/^[\u05D0-\u05EA]+$/.test(text)) return 'אותיות בעברית בלבד, בלי פיסוק ובלי מספרים';
  return null;
}

/* ------------------------------------------------------------------ Hebrew text */

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

function normalize(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0591-\u05C7\u200B-\u200F\u202A-\u202E]/g, '')
    .replace(/["'`\u05F3\u05F4\u2019]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .toLowerCase()
    .replace(/[^\u05D0-\u05EAa-z0-9]+/g, ' ')
    .trim();
}

const skeleton = (s) => s.replace(/[וי]/g, '');
const PREFIXES = 'והבלמשכ';
const SUFFIXES = ['', 'ים', 'ות', 'י', 'ה', 'ית'].map(normalize);

// Common words that only look like a prefix plus a two-letter root.
const EXEMPT = new Set(['מים', 'מהר', 'מצב', 'מגן', 'מכר', 'שכר', 'משם', 'מאז'].map((w) => w.replace(/ם$/, 'מ')));

function variants(token) {
  const out = [token];
  let t = token;
  for (let i = 0; i < 3 && t.length > 2 && PREFIXES.includes(t[0]); i++) {
    t = t.slice(1);
    out.push(t);
  }
  return out;
}

function forbiddenForms(entry) {
  const forms = new Set();
  for (const raw of entry.roots) {
    const n = normalize(raw);
    if (!n) continue;
    forms.add(n.replace(/ /g, ''));
    for (const part of n.split(' ')) if (part.length > 1) forms.add(part);
  }
  const word = normalize(entry.word);
  if (!word.includes(' ') && word.length >= 4 && /[הת]$/.test(word)) forms.add(word.slice(0, -1));
  return [...forms];
}

function isBlocked(clue, entry) {
  const tokens = normalize(clue).split(' ').filter(Boolean);
  if (!tokens.length) return false;
  // Catch spelled-out attempts such as single letters separated by spaces or dots.
  if (tokens.filter((t) => t.length === 1).length >= 2) tokens.push(tokens.join(''));
  return forbiddenForms(entry).some((form) => tokens.some((token) => {
    if (form.length >= 3) {
      if (token.includes(form)) return true;
      const sk = skeleton(form);
      return sk.length >= 3 && variants(skeleton(token)).some((v) => v.startsWith(sk));
    }
    const all = variants(token);
    if (all.some((v) => EXEMPT.has(v))) return false;
    return all.some((v) => SUFFIXES.some((s) => v === normalize(form + s)));
  }));
}

function guessMatches(guess, entry) {
  const clean = (s) => normalize(s).replace(/ /g, '').replace(/וו/g, 'ו').replace(/יי/g, 'י');
  const g = clean(guess);
  if (!g) return false;
  const targets = [clean(entry.word)];
  if (entry.word === 'אדווה') targets.push(clean('אדוה'));
  if (entry.word === 'ספריה') targets.push(clean('ספרייה'));
  return targets.some((w) => g === w || g === 'ה' + w || normalize(guess) === 'ה' + normalize(entry.word));
}

/* ------------------------------------------------------------------ helpers */

const rooms = new Map();
const rand = (n) => crypto.randomInt(n);
const pick = (list) => list[rand(list.length)];
const chance = (p) => Math.random() < p;
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const cleanText = (value, max) =>
  String(value ?? '').replace(/[\u0000-\u001F\u200B-\u200F\u202A-\u202E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanName = (value) => cleanText(value, 14);

const BOT_NAMES = [
  'נועה', 'איתי', 'תמר', 'יונתן', 'מאיה', 'עומר', 'שירה', 'אורי', 'ליאור', 'יעל',
  'דניאל', 'רוני', 'אביגיל', 'גיא', 'הדס', 'אלון', 'טליה', 'נדב', 'מיכל', 'עידו',
];

function makeLook(taken) {
  const shirts = ['#b4533c', '#3f6f8f', '#6d7f4b', '#8a5478', '#c99a3e', '#2f7a72', '#7b6a9e', '#a3453f', '#4d5d7a', '#d8cfbc'];
  const skins = ['#f3d3b5', '#e8b996', '#d19c74', '#b27b52', '#8d5a3b', '#f7dfc8'];
  const hairs = ['#1f1a17', '#3b2a1e', '#6b4226', '#a86b32', '#d9b26a', '#8f8a86', '#7a2e1d', '#e4e0d8'];
  const key = (l) => `${l.style}-${l.hair}-${l.skin}`;
  const freeShirts = shirts.filter((c) => !taken.some((l) => l.shirt === c));
  let look;
  do {
    look = {
      skin: pick(skins), hair: pick(hairs), style: rand(7), shirt: pick(freeShirts.length ? freeShirts : shirts),
      eyes: rand(4), mouth: rand(5), brows: rand(3), glasses: chance(0.25) ? 1 + rand(2) : 0,
      beard: chance(0.18) ? 1 + rand(2) : 0, collar: rand(3), freckles: chance(0.15) ? 1 : 0,
    };
  } while (taken.some((l) => key(l) === key(look)));
  return look;
}

function dressPlayers(room) {
  for (const p of room.players) {
    if (!p.look) p.look = makeLook(room.players.filter((o) => o.look).map((o) => o.look));
  }
}

function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => alphabet[rand(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function makePlayer(name, socket) {
  return {
    id: crypto.randomUUID().slice(0, 8),
    token: crypto.randomUUID(),
    socketId: socket ? socket.id : null,
    name,
    isBot: !socket,
    connected: true,
    left: false,
    look: null,
    ready: false,
    clues: [],
  };
}

function uniqueName(room, name) {
  let result = name;
  for (let i = 2; room.players.some((p) => p.name === result); i++) result = `${name} ${i}`;
  return result;
}

/* ------------------------------------------------------------------ state sent to clients */

// Each player gets a personal snapshot. This is the ONLY place game data leaves the server.
function stateFor(room, player) {
  const g = room.game;
  const state = {
    code: room.code,
    mode: room.mode,
    difficulty: room.difficulty,
    max: MAX_PLAYERS,
    phase: room.phase,
    hostId: room.hostId,
    youId: player.id,
    msLeft: room.deadline ? Math.max(0, room.deadline - Date.now()) : 0,
    duration: room.duration || 0,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, isBot: p.isBot, connected: p.connected && !p.left,
      look: p.look, clues: p.clues, ready: p.ready,
    })),
  };
  if (!g) {
    if (player.id === room.hostId) state.startBlock = startBlock(room);
    return state;
  }

  const phase = room.phase;
  const amImpostor = player.id === g.impostorId;
  const wordIsPublic = phase === 'verdict' || phase === 'after';

  state.gameNo = g.number;
  state.round = g.round;
  state.rounds = ROUNDS;
  state.turnId = phase === 'clues' ? g.order[g.turnIndex] : null;
  state.isImpostor = amImpostor;
  state.word = !amImpostor || wordIsPublic ? g.entry.word : null;

  if (phase === 'voting') state.myVote = g.votes[player.id] || null;
  if (phase === 'results' || phase === 'guess' || phase === 'verdict' || phase === 'after') {
    state.votes = g.votes;
    state.impostorId = g.impostorId;
  }
  if (wordIsPublic) {
    state.guess = g.guess;
    if (player.id === room.hostId) state.history = [...room.used];
  }
  if (phase === 'after') state.chat = room.chat;
  return state;
}

function broadcast(room) {
  for (const p of room.players) {
    if (p.isBot || p.left || !p.socketId) continue;
    io.to(p.socketId).emit('state', stateFor(room, p));
  }
}

/* ------------------------------------------------------------------ timers */

function clearTimers(room) {
  room.timers.forEach(clearTimeout);
  room.timers = [];
  room.deadline = 0;
}

function later(room, ms, fn) {
  room.timers.push(setTimeout(() => {
    if (rooms.get(room.code) !== room) return;
    try {
      fn();
    } catch (err) {
      console.error('timer error', err);
    }
  }, ms / SCALE));
}

function setPhase(room, phase, ms, onEnd) {
  clearTimers(room);
  room.phase = phase;
  room.duration = ms / SCALE;
  room.deadline = ms ? Date.now() + ms / SCALE : 0;
  if (ms && onEnd) later(room, ms, onEnd);
}

/* ------------------------------------------------------------------ game flow */

/* Which words each browser has already played. A word does not come back until all 120 were used. */
const ALL_WORDS = new Set(Object.values(BANK).flat().map((e) => e.word));
const histories = new Map();
const MAX_HISTORIES = 5000;
const LEVEL_DONE = 'כל 40 המילים ברמה הזו כבר שוחקו. בחרו רמה אחרת';

// "saved" is the browser's own copy, used to restore the list after a server restart.
function historyFor(clientId, saved) {
  const id = cleanText(clientId, 64) || crypto.randomUUID();
  let used = histories.get(id);
  if (!used) {
    used = new Set((Array.isArray(saved) ? saved.slice(0, ALL_WORDS.size) : []).filter((w) => ALL_WORDS.has(w)));
    if (histories.size >= MAX_HISTORIES) histories.delete(histories.keys().next().value);
    histories.set(id, used);
  }
  return used;
}

function freshWords(used, difficulty) {
  if (used.size >= ALL_WORDS.size) used.clear();
  return BANK[difficulty].filter((e) => !used.has(e.word));
}

function chooseWord(room) {
  const entry = pick(freshWords(room.used, room.difficulty));
  room.used.add(entry.word);
  return entry;
}

// Why the host cannot start yet, or null when the game may begin.
function startBlock(room) {
  if (room.players.length < MIN_PLAYERS) return 'מחכה לעוד שחקנים';
  if (room.players.some((p) => !p.connected)) return 'מחכה לשחקן שהתנתק';
  if (room.players.some((p) => p.id !== room.hostId && !p.ready)) return 'מחכה שכולם יהיו מוכנים';
  if (!freshWords(room.used, room.difficulty).length) return LEVEL_DONE;
  return null;
}

function startGame(room) {
  dressPlayers(room);
  room.players = shuffle(room.players);
  room.players.forEach((p) => {
    p.clues = [];
  });
  room.chat = [];
  room.game = {
    number: ++room.gameCount,
    entry: chooseWord(room),
    impostorId: pick(room.players).id,
    order: room.players.map((p) => p.id),
    turnIndex: rand(room.players.length),
    turnsTaken: 0,
    round: 1,
    votes: {},
    guess: null,
    blockedTries: 0,
    botUsed: new Set(),
  };
  setPhase(room, 'reveal', T.reveal, () => startTurn(room));
  broadcast(room);
}

const byId = (room, id) => room.players.find((p) => p.id === id);

function startTurn(room) {
  const g = room.game;
  const player = byId(room, g.order[g.turnIndex]);
  g.blockedTries = 0;
  if (!player || player.left) {
    setPhase(room, 'clues', 1500, () => endTurn(room, null));
  } else {
    setPhase(room, 'clues', T.turn, () => endTurn(room, null));
    if (player.isBot) later(room, 1800 + Math.random() * 2800, () => endTurn(room, botClue(room, player)));
  }
  broadcast(room);
}

function endTurn(room, text) {
  const g = room.game;
  const player = byId(room, g.order[g.turnIndex]);
  if (player) player.clues.push(text ? { text } : { skip: true });
  g.turnsTaken++;
  if (g.turnsTaken >= g.order.length * ROUNDS) return startVoting(room);
  g.turnIndex = (g.turnIndex + 1) % g.order.length;
  g.round = Math.floor(g.turnsTaken / g.order.length) + 1;
  startTurn(room);
}

function startVoting(room) {
  setPhase(room, 'voting', T.voting, () => {
    setPhase(room, 'results', T.results, () => startGuess(room));
    broadcast(room);
  });
  for (const bot of room.players.filter((p) => p.isBot)) {
    later(room, 1500 + Math.random() * 6500, () => {
      const target = botVote(room, bot);
      if (target) room.game.votes[bot.id] = target;
    });
  }
  broadcast(room);
}

function startGuess(room) {
  const impostor = byId(room, room.game.impostorId);
  setPhase(room, 'guess', T.guess, () => finishGuess(room, ''));
  if (!impostor || impostor.left) {
    later(room, 1500, () => finishGuess(room, ''));
  } else if (impostor.isBot) {
    later(room, 3000 + Math.random() * 3500, () => finishGuess(room, botGuess(room, impostor)));
  }
  broadcast(room);
}

function finishGuess(room, text) {
  const g = room.game;
  if (room.phase !== 'guess') return;
  const tally = {};
  for (const target of Object.values(g.votes)) tally[target] = (tally[target] || 0) + 1;
  const top = Math.max(0, ...Object.values(tally));
  const leaders = Object.keys(tally).filter((id) => tally[id] === top);
  g.guess = {
    text,
    timeout: !text,
    correct: guessMatches(text, g.entry),
    caught: leaders.length === 1 && leaders[0] === g.impostorId,
  };
  setPhase(room, 'verdict', T.verdict, () => startAfter(room));
  broadcast(room);
}

function startAfter(room) {
  if (room.mode === 'friends') {
    setPhase(room, 'after', T.chat, () => closeRoom(room));
  } else {
    setPhase(room, 'after', 0);
    // Forget an abandoned bot game after a while.
    later(room, 15 * 60 * 1000, () => closeRoom(room));
  }
  broadcast(room);
}

function closeRoom(room) {
  for (const p of room.players) {
    if (!p.isBot && !p.left && p.socketId) io.to(p.socketId).emit('closed', { code: room.code });
  }
  destroyRoom(room);
}

function destroyRoom(room) {
  clearTimers(room);
  clearTimeout(room.emptyTimer);
  rooms.delete(room.code);
}

/* ------------------------------------------------------------------ bots */

const sameText = (a, b) => normalize(a) === normalize(b);

function allClues(room) {
  return room.players.flatMap((p) => p.clues.filter((c) => !c.skip).map((c) => c.text));
}

// Public-information reasoning: which words of this level do the clues seen so far point to?
function inferFromClues(room, selfId) {
  const heard = new Set();
  for (const p of room.players) {
    if (p.id === selfId) continue;
    for (const c of p.clues) if (!c.skip) heard.add(normalize(c.text));
  }
  const cats = {};
  let best = [];
  let bestScore = 0;
  for (const entry of BANK[room.difficulty]) {
    const hits = entry.clues.filter((c) => heard.has(normalize(c))).length;
    const broadHits = entry.broad.filter((c) => heard.has(normalize(c))).length;
    const score = hits * 3 + (broadHits ? 0.5 : 0);
    if (hits || broadHits) cats[entry.cat] = (cats[entry.cat] || 0) + hits * 3 + broadHits;
    if (score > bestScore) {
      bestScore = score;
      best = [entry];
    } else if (score === bestScore && score > 0) best.push(entry);
  }
  const cat = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0] || null;
  return { cat, word: bestScore >= 3 ? pick(best) : null };
}

function botClue(room, bot) {
  const g = room.game;
  const level = room.difficulty;
  const spoken = allClues(room);
  // A clue must be new, and must never break the same rule that humans follow.
  const usable = (c) => !g.botUsed.has(c) && !spoken.some((s) => sameText(s, c)) && !isBlocked(c, g.entry);
  const firstUsable = (...pools) => {
    for (const pool of pools) {
      const list = pool.filter(usable);
      if (list.length) return pick(list);
    }
    return null;
  };

  let clue;
  if (bot.id !== g.impostorId) {
    const c = g.entry.clues;
    if (level === 'easy') clue = firstUsable(c.slice(0, 4), c, g.entry.broad);
    else if (level === 'medium') clue = firstUsable(c.slice(2, 6), c, g.entry.broad);
    else clue = firstUsable(c.slice(4), c.slice(2, 4), g.entry.broad, c);
  } else {
    const guess = inferFromClues(room, bot.id);
    const broadOfCat = (cat) => (cat ? BANK[level].find((e) => e.cat === cat).broad : []);
    if (level === 'easy') {
      const stranger = pick(BANK[level]);
      clue = chance(0.3) ? firstUsable(stranger.clues, VAGUE) : firstUsable(VAGUE);
    } else if (level === 'medium') {
      const catPool = chance(0.7) ? broadOfCat(guess.cat) : [];
      clue = firstUsable(catPool, VAGUE);
    } else {
      // Clever impostor: borrows a fitting clue once the others have given enough away.
      const specific = guess.word && chance(0.65) ? guess.word.clues : [];
      clue = firstUsable(specific, broadOfCat(guess.cat), VAGUE);
    }
  }
  clue = clue || firstUsable(VAGUE, FILLERS, g.entry.clues) || pick(FILLERS);
  g.botUsed.add(clue);
  return clue;
}

function suspicion(room, target) {
  const g = room.game;
  const entry = g.entry;
  const specific = new Set(entry.clues.map(normalize));
  const tokens = new Set(entry.clues.flatMap((c) => normalize(c).split(' ')).filter((t) => t.length >= 3));
  const broad = new Set(entry.broad.map(normalize));
  const vague = new Set(VAGUE.map(normalize));
  let score = 0;
  for (const c of target.clues) {
    if (c.skip) { score += 1; continue; }
    const n = normalize(c.text);
    if (specific.has(n)) score -= 2;
    else if (n.split(' ').some((t) => tokens.has(t))) score -= 1.2;
    else if (broad.has(n)) score += 0.6;
    else if (vague.has(n)) score += 1.5;
    else if (BANK[room.difficulty].some((e) => e !== entry && e.clues.some((x) => sameText(x, n)))) score += 1.6;
    else score += 0.2; // free text the bot cannot judge
    const echoed = room.players.some((p) => p !== target && p.clues.some((x) => !x.skip && sameText(x.text, n)));
    if (echoed) score += 0.3;
  }
  return score;
}

function botVote(room, bot) {
  const g = room.game;
  const others = room.players.filter((p) => p.id !== bot.id && !p.left);
  if (!others.length) return null;
  const level = room.difficulty;
  if (level === 'easy' && chance(0.65)) return pick(others).id;
  const noise = { easy: 4, medium: 2.2, hard: 0.5 }[level];

  if (bot.id === g.impostorId) {
    // The impostor does not know the word, so it cannot use the scoring above.
    if (level !== 'hard') return pick(others).id;
    const vague = new Set(VAGUE.map(normalize));
    const weight = (p) => p.clues.filter((c) => c.skip || vague.has(normalize(c.text))).length + Math.random() * 2;
    return others.map((p) => [p.id, weight(p)]).sort((a, b) => b[1] - a[1])[0][0];
  }
  return others
    .map((p) => [p.id, suspicion(room, p) + Math.random() * noise])
    .sort((a, b) => b[1] - a[1])[0][0];
}

function botGuess(room, bot) {
  const level = room.difficulty;
  const actual = room.game.entry;
  const guess = inferFromClues(room, bot.id);
  const skill = { easy: 0.15, medium: 0.35, hard: 0.55 }[level];
  // The chance of success depends on how much the others revealed in public.
  if (guess.word && guess.word.word === actual.word && chance(skill)) return actual.word;
  const sameCat = BANK[level].filter((e) => e !== actual && (!guess.cat || e.cat === guess.cat));
  return pick(sameCat.length ? sameCat : BANK[level].filter((e) => e !== actual)).word;
}

/* ------------------------------------------------------------------ sockets */

function findSeat(socket) {
  const room = rooms.get(socket.data.code);
  if (!room) return {};
  const player = room.players.find((p) => p.socketId === socket.id && !p.left);
  return player ? { room, player } : {};
}

function watchEmpty(room) {
  clearTimeout(room.emptyTimer);
  const anyone = room.players.some((p) => !p.isBot && !p.left && p.connected);
  if (!anyone) room.emptyTimer = setTimeout(() => destroyRoom(room), 60000);
}

function removeFromWaiting(room, player) {
  room.players = room.players.filter((p) => p !== player);
  if (!room.players.length) return destroyRoom(room);
  if (room.hostId === player.id) room.hostId = room.players[0].id;
  broadcast(room);
}

function leaveRoom(socket) {
  const { room, player } = findSeat(socket);
  socket.data.code = null;
  if (!room) return;
  if (room.mode === 'bots') return destroyRoom(room);
  if (room.phase === 'waiting') return removeFromWaiting(room, player);

  player.left = true;
  player.connected = false;
  player.socketId = null;
  if (!room.players.some((p) => !p.isBot && !p.left)) return destroyRoom(room);
  // Do not make the table wait for someone who is gone.
  if (room.phase === 'clues' && room.game.order[room.game.turnIndex] === player.id) endTurn(room, null);
  else broadcast(room);
  if (rooms.has(room.code)) watchEmpty(room);
}

function createRoom(mode, difficulty, used) {
  const room = {
    code: newCode(), mode, difficulty, phase: 'waiting', players: [], hostId: null,
    game: null, gameCount: 0, timers: [], deadline: 0, duration: 0, chat: [], used, emptyTimer: null,
  };
  rooms.set(room.code, room);
  return room;
}

function seat(room, socket, name) {
  const player = makePlayer(uniqueName(room, name), socket);
  room.players.push(player);
  dressPlayers(room);
  socket.data.code = room.code;
  return player;
}

function validSetup(data) {
  const name = cleanName(data.name);
  if (!name) return { error: 'צריך לכתוב שם' };
  if (!DIFFICULTIES.includes(data.difficulty)) return { error: 'צריך לבחור רמת קושי' };
  if (rooms.size >= MAX_ROOMS) return { error: 'השרת עמוס כרגע, נסו שוב בעוד כמה דקות' };
  const used = historyFor(data.clientId, data.history);
  if (!freshWords(used, data.difficulty).length) return { error: LEVEL_DONE };
  return { name, used, difficulty: data.difficulty };
}

io.on('connection', (socket) => {
  // Every handler receives a plain object and an acknowledgement function, even from a broken client.
  const on = (event, handler) => socket.on(event, (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      handler(data && typeof data === 'object' ? data : {}, reply);
    } catch (err) {
      console.error(event, err);
      reply({ ok: false, error: 'משהו השתבש, נסו שוב' });
    }
  });

  // Lets the start button confirm that the game server really answers.
  on('hello', (data, reply) => reply({ ok: true }));

  on('bots:start', (data, reply) => {
    const setup = validSetup(data);
    if (setup.error) return reply({ ok: false, error: setup.error });
    leaveRoom(socket);
    const room = createRoom('bots', setup.difficulty, setup.used);
    const me = seat(room, socket, setup.name);
    room.hostId = me.id;
    const total = MIN_PLAYERS + rand(MAX_PLAYERS - MIN_PLAYERS + 1); // 4 to 8, the human included
    for (const name of shuffle(BOT_NAMES.filter((n) => n !== setup.name)).slice(0, total - 1)) {
      room.players.push(makePlayer(name, null));
    }
    reply({ ok: true, code: room.code, token: me.token });
    startGame(room);
  });

  on('room:create', (data, reply) => {
    const setup = validSetup(data);
    if (setup.error) return reply({ ok: false, error: setup.error });
    leaveRoom(socket);
    const room = createRoom('friends', setup.difficulty, setup.used);
    const me = seat(room, socket, setup.name);
    room.hostId = me.id;
    reply({ ok: true, code: room.code, token: me.token });
    broadcast(room);
  });

  on('room:join', (data, reply) => {
    const name = cleanName(data.name);
    const code = cleanText(data.code, 8).toUpperCase();
    const room = rooms.get(code);
    if (!name) return reply({ ok: false, error: 'צריך לכתוב שם' });
    if (!room || room.mode !== 'friends') return reply({ ok: false, error: 'לא נמצא חדר עם הקוד הזה' });
    if (findSeat(socket).room === room) return reply({ ok: false, error: 'אתם כבר בחדר הזה' });
    if (room.players.length >= MAX_PLAYERS) return reply({ ok: false, error: 'החדר מלא' });
    if (room.phase !== 'waiting') return reply({ ok: false, error: 'המשחק בחדר הזה כבר התחיל' });
    leaveRoom(socket);
    const me = seat(room, socket, name);
    reply({ ok: true, code: room.code, token: me.token });
    broadcast(room);
  });

  on('room:ready', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.phase !== 'waiting') return reply({ ok: false });
    player.ready = Boolean(data.ready);
    reply({ ok: true });
    broadcast(room);
  });

  on('room:start', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.phase !== 'waiting') return reply({ ok: false });
    if (player.id !== room.hostId) return reply({ ok: false, error: 'רק מארח החדר יכול להתחיל' });
    const blocked = startBlock(room);
    if (blocked) return reply({ ok: false, error: blocked });
    reply({ ok: true });
    startGame(room);
  });

  on('clue', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.phase !== 'clues' || room.game.order[room.game.turnIndex] !== player.id) {
      return reply({ ok: false, error: 'זה לא התור שלך' });
    }
    const g = room.game;
    if (g.blockedTries >= MAX_BLOCKED_TRIES) return reply({ ok: false, locked: true, error: 'השורה ננעלה לתור הזה' });
    const raw = String(data.text ?? '').trim().slice(0, 60);
    if (!raw) return reply({ ok: false, error: 'צריך לכתוב רמז' });
    const formatError = wordFormatError(raw);
    if (formatError) return reply({ ok: false, error: formatError });
    const text = raw.slice(0, 30);
    if (isBlocked(text, g.entry)) {
      g.blockedTries++;
      const locked = g.blockedTries >= MAX_BLOCKED_TRIES;
      return reply({
        ok: false,
        locked,
        error: locked
          ? 'שלושה ניסיונות חסומים. השורה ננעלה לתור הזה'
          : 'חסום: אסור לכתוב את המילה הסודית או מילה מאותו שורש',
      });
    }
    reply({ ok: true });
    endTurn(room, text);
  });

  on('vote', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.phase !== 'voting' || Date.now() > room.deadline) return reply({ ok: false });
    const target = byId(room, String(data.target));
    if (!target || target.id === player.id) return reply({ ok: false });
    room.game.votes[player.id] = target.id;
    reply({ ok: true });
    socket.emit('state', stateFor(room, player));
  });

  on('guess', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.phase !== 'guess' || player.id !== room.game.impostorId) return reply({ ok: false });
    const text = String(data.text ?? '').trim().slice(0, 60);
    if (!text) return reply({ ok: false, error: 'צריך לכתוב ניחוש' });
    const formatError = wordFormatError(text);
    if (formatError) return reply({ ok: false, error: formatError });
    reply({ ok: true });
    finishGuess(room, text);
  });

  on('chat', (data, reply) => {
    const { room, player } = findSeat(socket);
    if (!room || room.mode !== 'friends' || room.phase !== 'after') return reply({ ok: false });
    const text = cleanText(data.text, 120);
    if (!text || Date.now() - (player.lastChat || 0) < 500) return reply({ ok: false });
    player.lastChat = Date.now();
    room.chat.push({ name: player.name, id: player.id, text });
    if (room.chat.length > 50) room.chat.shift();
    reply({ ok: true });
    broadcast(room);
  });

  on('resume', (data, reply) => {
    const room = rooms.get(String(data.code));
    const player = room && room.players.find((p) => p.token === data.token && !p.left);
    if (!player) return reply({ ok: false });
    player.socketId = socket.id;
    player.connected = true;
    socket.data.code = room.code;
    clearTimeout(room.emptyTimer);
    reply({ ok: true });
    broadcast(room);
  });

  on('leave', (data, reply) => {
    leaveRoom(socket);
    reply({ ok: true });
  });

  socket.on('disconnect', () => {
    const { room, player } = findSeat(socket);
    if (!room) return;
    player.connected = false;
    broadcast(room);
    if (room.phase === 'waiting') {
      setTimeout(() => {
        if (rooms.get(room.code) === room && room.phase === 'waiting' && !player.connected) {
          removeFromWaiting(room, player);
        }
      }, 25000);
    } else {
      watchEmpty(room);
    }
  });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  server.listen(port, () => console.log(`Imposter server listening on ${port}`));
}

module.exports = { BANK, VAGUE, FILLERS, isBlocked, guessMatches, normalize, wordFormatError };
