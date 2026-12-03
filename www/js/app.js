/**
 * منصة سراج | نظام متابعة المحفوظ القرآني
 * Core Logic & State Management - النسخة المحدثة
 * - الخط: IBM Plex Sans Arabic
 * - إخفاء وإظهار الأقسام ديناميكياً بحسب روتين أيام الأسبوع
 * - بطاقة يوم راحة مع أيقونة كوب الشاي عند خلو اليوم من المهام
 * - ميزة حذف التسجيل الصوتي بجانب كل تسجيل
 * - بدون إيموجيات نهائياً
 */

(function () {
  'use strict';

  // Days mapping in Arabic
  const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  // Default 10-day review schedule
  const DEFAULT_TEN_DAY_SCHEDULE = [
    { day: 1, nearReview: "سورة البقرة (1 - 75)", distantReview: "جزء عمّ (كاملاً)" },
    { day: 2, nearReview: "سورة البقرة (76 - 141)", distantReview: "سورة تبارك وسورة القلم" },
    { day: 3, nearReview: "سورة البقرة (142 - 202)", distantReview: "سور الحاقة والمعارج ونوح" },
    { day: 4, nearReview: "سورة البقرة (203 - 252)", distantReview: "سور الجن والمزمل والمدثر" },
    { day: 5, nearReview: "سورة البقرة (253 - 286)", distantReview: "سور القيامة والإنسان والمرسلات" },
    { day: 6, nearReview: "سورة آل عمران (1 - 60)", distantReview: "سور النبأ والنازعات وعبس" },
    { day: 7, nearReview: "سورة آل عمران (61 - 120)", distantReview: "سور التكوير والانفطار والمطففين" },
    { day: 8, nearReview: "سورة آل عمران (121 - 165)", distantReview: "سور الانشقاق والبروج والطارق" },
    { day: 9, nearReview: "سورة آل عمران (166 - 200)", distantReview: "من سورة الأعلى إلى سورة الضحى" },
    { day: 10, nearReview: "مراجعة شاملة للأسبوع", distantReview: "من سورة الشرح إلى سورة الناس" }
  ];

  const LEGACY_DEFAULT_NOTES = [
    "حفظ مقرر جديد ومراجعة المقررات",
    "متابعة الحفظ وتثبيت الأوجه السابقة",
    "التكرار وسرد المقرر لرفيقة",
    "حفظ وتثبيت المقدار المقرر",
    "إتمام حفظ الأسبوع والمراجعة الدورية",
    "مراجعة وتثبيت ما تم حفظه خلال الأسبوع كاملاً"
  ];

  // خريطة بداية ونهاية السور لكل جزء
  const JUZ_SURAH_MAP = [
    { juz: 1, from: 1, to: 2 },
    { juz: 2, from: 2, to: 2 },
    { juz: 3, from: 2, to: 3 },
    { juz: 4, from: 3, to: 4 },
    { juz: 5, from: 4, to: 4 },
    { juz: 6, from: 4, to: 5 },
    { juz: 7, from: 5, to: 6 },
    { juz: 8, from: 6, to: 7 },
    { juz: 9, from: 7, to: 8 },
    { juz: 10, from: 8, to: 9 },
    { juz: 11, from: 9, to: 11 },
    { juz: 12, from: 11, to: 12 },
    { juz: 13, from: 12, to: 14 },
    { juz: 14, from: 15, to: 16 },
    { juz: 15, from: 17, to: 18 },
    { juz: 16, from: 18, to: 20 },
    { juz: 17, from: 21, to: 22 },
    { juz: 18, from: 23, to: 25 },
    { juz: 19, from: 25, to: 27 },
    { juz: 20, from: 27, to: 29 },
    { juz: 21, from: 29, to: 33 },
    { juz: 22, from: 33, to: 36 },
    { juz: 23, from: 36, to: 39 },
    { juz: 24, from: 39, to: 41 },
    { juz: 25, from: 41, to: 45 },
    { juz: 26, from: 46, to: 51 },
    { juz: 27, from: 51, to: 57 },
    { juz: 28, from: 58, to: 66 },
    { juz: 29, from: 67, to: 77 },
    { juz: 30, from: 78, to: 114 }
  ];

  function getRoutineDayMode(routine) {
    if (!routine) return 'rest';
    if (routine.dayMode === 'test' || routine.isWeeklyTestDay) return 'test';
    if (routine.dayMode === 'sard' || routine.isSardDay) return 'sard';
    if (routine.dayMode === 'memo') return 'memo';
    if (routine.dayMode === 'rest') return 'rest';

    const rawNote = ((routine.customTask !== undefined ? routine.customTask : routine.note) || '').trim();
    if (routine.isExamDay || rawNote.includes('سرد')) {
      return 'sard';
    }
    if (rawNote.includes('اختبار أسبوعي')) {
      return 'test';
    }
    const hasAnyStandard = !!(routine.hasNew || routine.hasConsolidation || routine.hasNearReview || routine.hasDistantReview);
    if (!hasAnyStandard || rawNote.includes('راحة') || rawNote.includes('إجازة') || rawNote.includes('عطلة')) {
      return 'rest';
    }
    return 'memo';
  }

  function getCustomTasksForDay(routine) {
    if (!routine) return [];
    const mode = getRoutineDayMode(routine);
    if (mode === 'sard' || mode === 'test') return [];
    const text = (routine.customTask !== undefined ? routine.customTask : routine.note) || '';
    const trimmed = text.trim();
    if (!trimmed) return [];
    if (LEGACY_DEFAULT_NOTES.includes(trimmed)) return [];
    if (trimmed.includes("راحة") || trimmed.includes("إجازة") || trimmed.includes("عطلة")) {
      if (trimmed === "يوم راحة وقراءة سورة الكهف") {
        return ["قراءة سورة الكهف"];
      }
      return [];
    }
    if (trimmed.includes("سرد") || trimmed.includes("اختبار أسبوعي") || routine.isExamDay) {
      return [];
    }

    const lines = trimmed.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 1 && lines[0].includes('،')) {
      const parts = lines[0].split(/[،,]/).map(s => s.trim()).filter(Boolean);
      const hasAyahKeywords = parts.some(p => p.includes('آية') || p.includes('آيات') || /^\d+$/.test(p));
      if (!hasAyahKeywords && parts.length > 1) {
        return parts;
      }
    }
    return lines.length > 0 ? lines : [trimmed];
  }

  // Default weekly routine configuration
  const DEFAULT_WEEKLY_SCHEDULE = {
    saturday: { name: "السبت", hasNew: true, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    sunday: { name: "الأحد", hasNew: true, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    monday: { name: "الإثنين", hasNew: true, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    tuesday: { name: "الثلاثاء", hasNew: true, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    wednesday: { name: "الأربعاء", hasNew: true, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    thursday: { name: "الخميس", hasNew: false, hasConsolidation: true, hasNearReview: true, hasDistantReview: true, customTask: "", note: "" },
    friday: { name: "الجمعة", hasNew: false, hasConsolidation: false, hasNearReview: false, hasDistantReview: false, customTask: "قراءة سورة الكهف", note: "يوم راحة وقراءة سورة الكهف" }
  };

  const CUSTOM_DAILY_TASKS_STORAGE_KEY = 'customDailyTasks';

  function createDefaultCustomDailyTasks() {
    return [
      { id: 'memo_listening', section: 'memo', name: 'الاستماع للقارئ', count: 2, desc: 'سماع التلاوة بإنصات وتأمل', builtinKey: 'listening' },
      { id: 'memo_tafsir', section: 'memo', name: 'تفسير المقرر', count: 1, desc: 'فهم معاني الآيات من التفسير', builtinKey: 'tafsir' },
      { id: 'memo_initial', section: 'memo', name: 'الحفظ الأولي', count: 1, desc: 'إتمام الحفظ وسرده غيباً', builtinKey: 'initialReview' },
      { id: 'memo_repetition', section: 'memo', name: 'التكرار', count: 7, desc: 'تكرار الآيات لترسيخ الحفظ', builtinKey: 'repetition' },
      { id: 'memo_friend', section: 'memo', name: 'السرد لرفيقة', count: 1, desc: 'تسميع المقرر غيباً', builtinKey: 'friend' },
      { id: 'cons_prev_pages', section: 'consolidation', name: 'سرد الأوجه السابقة', count: 1, desc: 'سرد غيبي متصل من السورة', builtinKey: 'prevPages' },
      { id: 'cons_prev_quarters', section: 'consolidation', name: 'سرد أرباع السورة السابقة', count: 1, desc: 'تثبيت أرباع السورة السابقة دورياً', builtinKey: 'prevSurahQuarters' },
      { id: 'rev_daily', section: 'review', name: 'سرد الأجزاء اليومية', count: 2, desc: 'مراجعة الأجزاء اليومية المقررة', builtinKey: 'dailyReview' }
    ];
  }

  function normalizeCustomDailyTasks(list) {
    if (!Array.isArray(list)) return createDefaultCustomDailyTasks();
    const validSections = { memo: true, consolidation: true, review: true };
    const seenIds = new Set();
    const out = [];
    list.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      if (item.id === 'rev_mutashabihat' || item.builtinKey === 'mutashabihat') return;
      const section = validSections[item.section] ? item.section : 'memo';
      const name = String(item.name || '').trim();
      if (!name) return;
      const count = Math.max(1, Math.min(50, parseInt(item.count, 10) || 1));
      let id = String(item.id || '').trim() || `task_${section}_${idx + 1}`;
      while (seenIds.has(id)) {
        id = `${id}_${idx}`;
      }
      seenIds.add(id);
      const entry = { id, section, name, count };
      if (item.desc) entry.desc = String(item.desc);
      if (item.builtinKey) entry.builtinKey = String(item.builtinKey);
      out.push(entry);
    });
    return out;
  }

  function loadCustomDailyTasksFromStorage() {
    try {
      const uid = window.quranStorage && window.quranStorage.uid;
      let raw = null;
      if (uid && uid !== 'guest_user') {
        raw = localStorage.getItem(`${CUSTOM_DAILY_TASKS_STORAGE_KEY}_${uid}`);
      }
      if (raw === null && (!uid || uid === 'guest_user')) {
        raw = localStorage.getItem(CUSTOM_DAILY_TASKS_STORAGE_KEY);
      }
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = normalizeCustomDailyTasks(parsed);
          if (normalized.length !== parsed.length) {
            try {
              const cleanedJson = JSON.stringify(normalized);
              localStorage.setItem(CUSTOM_DAILY_TASKS_STORAGE_KEY, cleanedJson);
              if (uid && uid !== 'guest_user') {
                localStorage.setItem(`${CUSTOM_DAILY_TASKS_STORAGE_KEY}_${uid}`, cleanedJson);
              }
            } catch (_) { }
          }
          return normalized;
        }
      }
    } catch (_) { }
    return createDefaultCustomDailyTasks();
  }

  function saveCustomDailyTasksToStorage(tasks) {
    const normalized = normalizeCustomDailyTasks(tasks);
    AppState.customDailyTasks = normalized;
    try {
      const json = JSON.stringify(normalized);
      localStorage.setItem(CUSTOM_DAILY_TASKS_STORAGE_KEY, json);
      const uid = window.quranStorage && window.quranStorage.uid;
      if (uid && uid !== 'guest_user') {
        localStorage.setItem(`${CUSTOM_DAILY_TASKS_STORAGE_KEY}_${uid}`, json);
      }
    } catch (_) { }
    return normalized;
  }

  function getCustomDailyTasks(section = null) {
    if (!Array.isArray(AppState.customDailyTasks)) {
      AppState.customDailyTasks = loadCustomDailyTasksFromStorage();
    }
    if (!section) return AppState.customDailyTasks;
    return AppState.customDailyTasks.filter(t => t.section === section);
  }

  function formatTimesParen(count) {
    const n = Math.max(1, Math.min(50, parseInt(count, 10) || 1));
    if (n <= 1) return '';
    return n <= 10 ? `(${n} مرات)` : `(${n} مرة)`;
  }

  function getDailyTaskProgress(log, task) {
    if (!log || !task) return 0;
    const target = Math.max(1, Math.min(50, parseInt(task.count, 10) || 1));
    if (log.dailyTaskProgress && typeof log.dailyTaskProgress[task.id] === 'number' && !isNaN(log.dailyTaskProgress[task.id])) {
      return Math.max(0, Math.min(target, Math.floor(log.dailyTaskProgress[task.id])));
    }
    let val = 0;
    const key = task.builtinKey || task.id;
    if (key === 'listening' || task.id === 'memo_listening') {
      val = Array.isArray(log.listeningChecks) ? log.listeningChecks.filter(Boolean).length : 0;
    } else if (key === 'tafsir' || task.id === 'memo_tafsir') {
      val = log.tafsirCheck ? target : 0;
    } else if (key === 'initialReview' || task.id === 'memo_initial') {
      val = log.initialReviewCheck ? target : 0;
    } else if (key === 'repetition' || task.id === 'memo_repetition') {
      val = parseInt(log.repetitionCounter, 10) || 0;
    } else if (key === 'friend' || task.id === 'memo_friend') {
      val = Array.isArray(log.friendRecitationChecks) ? log.friendRecitationChecks.filter(Boolean).length : 0;
    } else if (key === 'prevPages' || task.id === 'cons_prev_pages') {
      val = (log.prevPagesCheck || (log.prevPagesCounter || 0) >= 5) ? target : (parseInt(log.prevPagesCounter, 10) || 0);
    } else if (key === 'prevSurahQuarters' || task.id === 'cons_prev_quarters') {
      val = log.lastTenPagesCheck ? target : 0;
    } else if (key === 'dailyReview' || task.id === 'rev_daily') {
      if (AppState.reviewSystemMode === 'single') {
        val = log.nearReviewCheck ? target : 0;
      } else if (log.nearReviewCheck && log.distantReviewCheck) {
        val = target;
      } else if (log.nearReviewCheck || log.distantReviewCheck) {
        val = Math.min(target, 1);
      } else {
        val = 0;
      }
    }
    return Math.max(0, Math.min(target, val));
  }

  function setDailyTaskProgress(log, task, nextVal) {
    if (!log || !task) return 0;
    const target = Math.max(1, Math.min(50, parseInt(task.count, 10) || 1));
    const val = Math.max(0, Math.min(target, parseInt(nextVal, 10) || 0));
    if (!log.dailyTaskProgress || typeof log.dailyTaskProgress !== 'object') {
      log.dailyTaskProgress = {};
    }
    log.dailyTaskProgress[task.id] = val;

    const key = task.builtinKey || task.id;
    const done = val >= target;
    if (key === 'listening' || task.id === 'memo_listening') {
      const slots = Math.max(3, target);
      log.listeningChecks = Array.from({ length: slots }, (_, idx) => idx < val);
    } else if (key === 'tafsir' || task.id === 'memo_tafsir') {
      log.tafsirCheck = done;
    } else if (key === 'initialReview' || task.id === 'memo_initial') {
      log.initialReviewCheck = done;
    } else if (key === 'repetition' || task.id === 'memo_repetition') {
      log.repetitionCounter = val;
    } else if (key === 'friend' || task.id === 'memo_friend') {
      const slots = Math.max(2, target);
      log.friendRecitationChecks = Array.from({ length: slots }, (_, idx) => idx < val);
    } else if (key === 'prevPages' || task.id === 'cons_prev_pages') {
      log.prevPagesCheck = done;
      log.prevPagesCounter = done ? 5 : val;
    } else if (key === 'prevSurahQuarters' || task.id === 'cons_prev_quarters') {
      log.lastTenPagesCheck = done;
    } else if (key === 'dailyReview' || task.id === 'rev_daily') {
      if (AppState.reviewSystemMode === 'single') {
        log.nearReviewCheck = done;
        log.distantReviewCheck = false;
      } else if (target <= 1) {
        log.nearReviewCheck = done;
        log.distantReviewCheck = done;
      } else {
        log.nearReviewCheck = val >= 1;
        log.distantReviewCheck = done;
      }
    }
    return val;
  }

  function defaultPlanConfig() {
    return {
      memoRep: { enabled: true, target: 10 },
      listening: { enabled: true, target: 3 },
      recording: { enabled: true, target: 3 },
      friend: { enabled: true, target: 2 },
      nearReview: { enabled: true },
      distantReview: { enabled: true },
      consolidation: { enabled: true, target: 5 }
    };
  }

  // State object
  const AppState = {
    selectedDate: getTodayDateString(),
    activeCycleDay: 1, // 1 to totalCycleDays
    cycleAnchor: null,
    reviewDirection: null, // 'forward' | 'backward' (resolved via getReviewDirection)
    totalCycleDays: 10, // Default 10 days
    reviewPathType: 'split',
    reviewSystemMode: 'dual', // 'dual' (قديم وجديد) or 'single' (مسار واحد)
    reverseMemorizationOrder: false, // true: من الناس للبقرة (عكسي) | false: من البقرة للناس
    surahConfig: {
      name: "البقرة",
      totalVerses: 286,
      currentVerse: 45,
      dailyTarget: 5
    },
    tenDaySchedule: JSON.parse(JSON.stringify(DEFAULT_TEN_DAY_SCHEDULE)),
    weeklySchedule: JSON.parse(JSON.stringify(DEFAULT_WEEKLY_SCHEDULE)),
    dailyLogs: {},
    completedSurahs: [],
    planConfig: defaultPlanConfig(),
    customDailyTasks: null,
    ayahBookmarks: {},
    flaggedAyahs: [],
    ayahNotes: {},
    ayahHighlights: {},
    pageNotes: {},
    tathbeetState: null,
    isConsolidationMode: (() => {
      try { return localStorage.getItem('seraj_tathbeet_mode') === 'true'; } catch (_) { return false; }
    })()
  };
  window.AppState = AppState;

  function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDate(s) {
    if (!s || typeof s !== 'string') return new Date();
    const p = s.split('-');
    if (p.length < 3) return new Date();
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10), 12, 0, 0);
  }
  window.parseDate = parseDate;

  function getCycleDaysCount() {
    return AppState.totalCycleDays || (AppState.tenDaySchedule ? AppState.tenDaySchedule.length : 10);
  }

  function updateCycleDaysCount(newCount, showNotification = true) {
    newCount = parseInt(newCount) || 10;
    if (newCount < 1) newCount = 1;
    if (newCount > 365) newCount = 365;
    AppState.totalCycleDays = newCount;

    if (!AppState.tenDaySchedule) AppState.tenDaySchedule = [];
    const currentLen = AppState.tenDaySchedule.length;

    if (newCount > currentLen) {
      for (let d = currentLen + 1; d <= newCount; d++) {
        AppState.tenDaySchedule.push({
          day: d,
          nearReview: `المقرر القريب لليوم ${d}`,
          distantReview: `المقرر البعيد لليوم ${d}`,
          singleReview: `المقرر اليومي لليوم ${d}`
        });
      }
    } else if (newCount < currentLen) {
      AppState.tenDaySchedule = AppState.tenDaySchedule.slice(0, newCount);
    }

    if (AppState.activeCycleDay > newCount) {
      AppState.activeCycleDay = 1;
      AppState.cycleAnchor = null;
    }

    persistState();
    renderAll();
    if (showNotification) {
      showToast(`عدّلنا دورة المراجعة إلى ${newCount} يوم`);
    }
  }

  // Create default daily log entry
  function createEmptyDailyLog(cycleDay = 1) {
    return {
      // New memorization (الحفظ الجديد)
      listeningChecks: [false, false, false],
      tafsirCheck: false,
      initialReviewCheck: false,
      audioRecordingChecks: [false, false, false],
      repetitionCounter: 0,
      friendRecitationChecks: [false, false],

      // Consolidation (التثبيت)
      prevPagesCheck: false,
      prevPagesCounter: 0,
      lastTenPagesCheck: false,

      // Periodic review (المراجعة الدورية)
      nearReviewCheck: false,
      distantReviewCheck: false,
      weeklyTestCheck: false,
      dailyTaskProgress: {},
      cycleDay: cycleDay,
      notes: "",
      customTasks: {}
    };
  }


  function getReviewDirection() {
    if (AppState.reviewDirection === 'backward' || AppState.reviewDirection === 'forward') {
      return AppState.reviewDirection;
    }
    try {
      const direct = localStorage.getItem('tibyan_review_direction');
      if (direct === 'backward' || direct === 'forward') {
        AppState.reviewDirection = direct;
        return direct;
      }
      const profStr = localStorage.getItem('tibyan_user_profile');
      if (profStr) {
        const prof = JSON.parse(profStr);
        const pDir = prof && prof.schedule && prof.schedule.reviewDirection;
        if (pDir === 'backward' || pDir === 'forward') {
          AppState.reviewDirection = pDir;
          return pDir;
        }
      }
    } catch (_) { }
    return 'forward';
  }

  function setReviewDirection(dir) {
    const normalized = (dir === 'backward') ? 'backward' : 'forward';
    AppState.reviewDirection = normalized;
    try {
      localStorage.setItem('tibyan_review_direction', normalized);
      const prof = JSON.parse(localStorage.getItem('tibyan_user_profile')) || {};
      if (!prof.schedule) prof.schedule = {};
      prof.schedule.reviewDirection = normalized;
      localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
      if (window.quranStorage && window.quranStorage.uid) {
        localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
      }
    } catch (_) { }
    return normalized;
  }

  function stepCycleDay(currentDay, totalDays, dir) {
    const total = Math.max(1, parseInt(totalDays, 10) || 1);
    const cur = Math.min(total, Math.max(1, parseInt(currentDay, 10) || 1));
    const effectiveDir = dir || getReviewDirection();
    if (effectiveDir === 'backward') {
      return cur <= 1 ? total : cur - 1;
    }
    return (cur % total) + 1;
  }

  function getNextReviewDateString(fromDateStr) {
    const cur = parseDate(fromDateStr);
    for (let i = 0; i < 14; i++) {
      cur.setDate(cur.getDate() + 1);
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      const str = `${y}-${m}-${d}`;
      const r = routineFor(str);
      if (r && (r.hasNearReview || r.hasDistantReview)) {
        return str;
      }
    }
    const nextDay = parseDate(fromDateStr);
    nextDay.setDate(nextDay.getDate() + 1);
    return `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;
  }

  function getCycleDayForDate(dateStr) {
    const totalDays = getCycleDaysCount();
    if (totalDays <= 0) return 1;

    let anchor = AppState.cycleAnchor;
    if (!anchor || !anchor.date) {
      const todayStr = getTodayDateString();
      const pastDates = AppState.dailyLogs ? Object.keys(AppState.dailyLogs).filter(d => d < todayStr).sort() : [];
      if (pastDates.length > 0) {
        const lastPast = pastDates[pastDates.length - 1];
        const pastLog = AppState.dailyLogs[lastPast];
        anchor = { date: lastPast, cycleDay: (pastLog && pastLog.cycleDay) || 1 };
      } else {
        const yDate = new Date();
        yDate.setDate(yDate.getDate() - 1);
        const yStr = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, '0')}-${String(yDate.getDate()).padStart(2, '0')}`;
        anchor = { date: yStr, cycleDay: 1 };
      }
      AppState.cycleAnchor = anchor;
    }

    if (dateStr === anchor.date) {
      const rawAnchor = (anchor.cycleDay - 1) % totalDays;
      return (rawAnchor < 0 ? rawAnchor + totalDays : rawAnchor) + 1;
    }

    const dAnchor = parseDate(anchor.date);
    const dTarget = parseDate(dateStr);
    const isForward = dTarget > dAnchor;
    const stepSign = getReviewDirection() === 'backward' ? -1 : 1;

    let reviewDaysCount = 0;
    let cur = new Date(dAnchor.getTime());

    if (isForward) {
      while (true) {
        cur.setDate(cur.getDate() + 1);
        const curY = cur.getFullYear();
        const curM = String(cur.getMonth() + 1).padStart(2, '0');
        const curD = String(cur.getDate()).padStart(2, '0');
        const curStr = `${curY}-${curM}-${curD}`;

        const routine = routineFor(curStr);
        if (routine && (routine.hasNearReview || routine.hasDistantReview)) {
          reviewDaysCount++;
        }
        if (curStr === dateStr || cur >= dTarget) break;
      }
      const raw = (anchor.cycleDay - 1 + stepSign * reviewDaysCount) % totalDays;
      return (raw < 0 ? raw + totalDays : raw) + 1;
    } else {
      while (true) {
        cur.setDate(cur.getDate() - 1);
        const curY = cur.getFullYear();
        const curM = String(cur.getMonth() + 1).padStart(2, '0');
        const curD = String(cur.getDate()).padStart(2, '0');
        const curStr = `${curY}-${curM}-${curD}`;

        const routine = routineFor(curStr);
        if (routine && (routine.hasNearReview || routine.hasDistantReview)) {
          reviewDaysCount++;
        }
        if (curStr === dateStr || cur <= dTarget) break;
      }
      const raw = (anchor.cycleDay - 1 - stepSign * reviewDaysCount) % totalDays;
      return (raw < 0 ? raw + totalDays : raw) + 1;
    }
  }

  // Get active log for current selected date
  function getCurrentDailyLog() {
    const date = AppState.selectedDate;
    if (!AppState.dailyLogs[date]) {
      AppState.dailyLogs[date] = createEmptyDailyLog(getCycleDayForDate(date));
    }
    return ensureLog(AppState.dailyLogs[date]);
  }

  // Get active day routine for a specific date or selected date
  function getRoutineForDate(dateStr) {
    const targetDate = dateStr || AppState.selectedDate;
    if (!targetDate || typeof targetDate !== 'string') return DEFAULT_WEEKLY_SCHEDULE.saturday;
    const dateParts = targetDate.split('-');
    if (dateParts.length < 3) return DEFAULT_WEEKLY_SCHEDULE.saturday;
    const dateObj = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));
    const dayIndex = isNaN(dateObj.getTime()) ? 0 : dateObj.getDay();
    const dayKey = DAY_KEYS[dayIndex];
    return AppState.weeklySchedule[dayKey] || DEFAULT_WEEKLY_SCHEDULE[dayKey];
  }

  function getSelectedDayRoutine() {
    return getRoutineForDate(AppState.selectedDate);
  }

  function hasMissed(l) {
    return !!(l && l.missed && (l.missed.memo || l.missed.consolidation || l.missed.review));
  }

  // فحص مسار واتجاه الحفظ (من الناس للفاتحة أو من الفاتحة للناس)
  function isReverseMemorization() {
    if (AppState.reverseMemorizationOrder === true) return true;
    if (AppState.planConfig && AppState.planConfig.direction === 'nas_to_fatihah') return true;
    try {
      const pStr = localStorage.getItem('tibyan_user_profile');
      if (pStr) {
        const p = JSON.parse(pStr);
        if (p && p.memorization && p.memorization.direction === 'nas_to_fatihah') {
          return true;
        }
      }
    } catch (_) { }
    return false;
  }
  window.isReverseMemorization = isReverseMemorization;

  // فحص ما إذا كان المستخدم قد تجاوز الوجه الأول من السورة الحالية ولديه أوجه سابقة فعلية
  function hasCompletedPreviousPageInCurrentSurah() {
    if (!AppState.surahConfig) return false;
    const currentVerse = parseInt(AppState.surahConfig.currentVerse, 10) || 0;
    if (currentVerse <= 0) return false;

    const curName = AppState.surahConfig.name || 'البقرة';
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);

    let surahId = null;
    if (surahs.length > 0) {
      const sObj = surahs.find(s => s.name === curName);
      if (sObj) surahId = sObj.id;
    }
    if (!surahId) surahId = 2;

    const map = (typeof QURAN_AYAH_PAGE_MAP !== 'undefined') ? QURAN_AYAH_PAGE_MAP : (window.QURAN_AYAH_PAGE_MAP || null);
    if (!map || !map[surahId]) {
      return currentVerse > 15;
    }

    const pages = map[surahId];
    // إذا كانت السورة وجه واحد أو أقل، فلا توجد أوجه سابقة في السورة نفسها
    if (pages.length <= 1) return false;

    // نهاية الوجه الأول من هذه السورة
    const firstPageEndVerse = pages[0][0];
    return currentVerse > firstPageEndVerse;
  }
  window.hasCompletedPreviousPageInCurrentSurah = hasCompletedPreviousPageInCurrentSurah;

  // Calculate daily completion score dynamically based on customDailyTasks & active day routine
  function calculateDailyProgress(log, forDateStr = null) {
    if (!log) return { completed: 0, total: 0, percent: 0 };
    const dateStr = forDateStr || (log && log.date) || AppState.selectedDate;
    const isLiveConsForDate = !!(AppState.isConsolidationMode && dateStr === AppState.selectedDate);
    if (isLiveConsForDate) {
      const tSurahName = getActiveTathbeetSurahName() || (AppState.surahConfig && AppState.surahConfig.name) || 'الفاتحة';
      const tProg = getSurahTathbeetProgress(tSurahName);
      const totalQ = Math.max(1, tProg.totalQuarters || 1);
      const pct = Math.min(100, Math.round(tProg.percent || 0));
      return {
        completed: tProg.completedQuarters || 0,
        total: totalQ,
        percent: pct,
        isConsolidation: true
      };
    }

    if (log && log.isConsolidationSession && log.consolidationSnapshot && log.consolidationSnapshot.percent >= 100) {
      return {
        completed: log.consolidationSnapshot.completed || 1,
        total: log.consolidationSnapshot.total || 1,
        percent: 100,
        isConsolidation: true
      };
    }

    const routine = getRoutineForDate(dateStr);
    let completed = 0;
    let total = 0;

    const missed = log.missed || {};
    const plan = AppState.planConfig || defaultPlanConfig();

    const dayMode = getRoutineDayMode(routine);
    const isSardDay = dayMode === 'sard';
    const isTestDay = dayMode === 'test';
    const isRestDay = dayMode === 'rest';

    const memoTasks = getCustomDailyTasks('memo');
    const consTasks = getCustomDailyTasks('consolidation');
    const revTasks = getCustomDailyTasks('review');

    // New memorization tasks (skipped during consolidation days, khatim profile, sard, test, or rest days)
    const isUnderTathbeet = isLiveConsForDate || !!(log && log.isConsolidationSession);
    const isKhatimProfile = (AppState.userProfile && AppState.userProfile.profileType === 'khatim') ||
      (AppState.userProfile && AppState.userProfile.memorization && AppState.userProfile.memorization.type === 'khatim');
    const isNewMemoEnabledInPlan = !plan.newMemo || plan.newMemo.enabled !== false;
    const isNewMemoActive = !isSardDay && !isTestDay && !isRestDay && !isUnderTathbeet && !isKhatimProfile && isNewMemoEnabledInPlan && routine && routine.hasNew && memoTasks.length > 0 && !missed.memo;

    if (isNewMemoActive) {
      memoTasks.forEach(task => {
        total += 1;
        completed += Math.min(1, getDailyTaskProgress(log, task) / Math.max(1, task.count));
      });
    }

    // Weekly test card (يوم الاختبار الأسبوعي — بدلاً من الحفظ الجديد)
    if (isTestDay && !isRestDay && !missed.memo) {
      total += 1;
      if (log.weeklyTestCheck || log.weeklyExamCheck) {
        completed += 1;
      }
    }

    // Consolidation tasks
    if (!isSardDay && !isRestDay && routine && routine.hasConsolidation && consTasks.length > 0 && !missed.consolidation) {
      consTasks.forEach(task => {
        total += 1;
        completed += Math.min(1, getDailyTaskProgress(log, task) / Math.max(1, task.count));
      });
    }

    // Periodic review tasks
    const isReviewDay = routine && (routine.hasNearReview || routine.hasDistantReview);
    if (!isSardDay && !isRestDay && isReviewDay && revTasks.length > 0 && !missed.review) {
      revTasks.forEach(task => {
        total += 1;
        completed += Math.min(1, getDailyTaskProgress(log, task) / Math.max(1, task.count));
      });
    }

    // Custom tasks from weekly schedule (يتم تجاهلها في أيام الراحة أو السرد أو الاختبار)
    if (!isRestDay && !isSardDay && !isTestDay) {
      const customTasks = getCustomTasksForDay(routine);
      if (customTasks.length > 0) {
        const cTasks = log.customTasks || {};
        customTasks.forEach(task => {
          total += 1;
          if (cTasks[task]) completed++;
        });
      }
    }

    // مهام السرد الأسبوعي (يوم السرد الحصري: مهمتان - سرد الحفظ + سرد المراجعة)
    if (isSardDay && !isRestDay) {
      total += 2;
      if (log.weeklyMemoExamCheck) completed++;
      if (log.weeklyReviewExamCheck) completed++;
      if (!log.weeklyMemoExamCheck && !log.weeklyReviewExamCheck && log.weeklyExamCheck) {
        completed += 2;
      }
    }

    const anyMissed = hasMissed(log);
    const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : (anyMissed ? 0 : 100);
    return { completed: Math.round(completed), total, percent };
  }

  // Unified day completion checker
  function isDayCompleted(dateStr) {
    if (!dateStr) return false;
    const routine = getRoutineForDate(dateStr);
    if (getRoutineDayMode(routine) === 'rest') return true; // Streak Safe for Rest Day
    const log = (AppState.dailyLogs && AppState.dailyLogs[dateStr]) || null;
    if (!log) return false;
    const stats = calculateDailyProgress(log, dateStr);
    return stats.total > 0 && stats.percent >= 100;
  }
  window.isDayCompleted = isDayCompleted;

  function triggerHaptic(duration = 20) {
    if (navigator.vibrate) {
      try { navigator.vibrate(duration); } catch (e) { }
    }
  }

  async function persistState() {
    const curMushafPage = parseInt(localStorage.getItem('tibyan_mushaf_page'), 10) || 1;

    // تجميع حالة التثبيت بالأرباع بدقة
    const tathbeetState = {
      activeSurah: localStorage.getItem('seraj_active_tathbeet_surah') || (AppState.tathbeetState && AppState.tathbeetState.activeSurah) || null,
      isCleared: localStorage.getItem('seraj_tathbeet_cleared') === 'true' || !!(AppState.tathbeetState && AppState.tathbeetState.isCleared),
      isConsolidationMode: !!AppState.isConsolidationMode,
      surahMemorizedDate: (AppState.surahConfig && AppState.surahConfig.surahMemorizedDate) || (AppState.tathbeetState && AppState.tathbeetState.surahMemorizedDate) || localStorage.getItem('seraj_surah_memorized_date') || '',
      consolidationCompletedDate: (AppState.surahConfig && AppState.surahConfig.consolidationCompletedDate) || (AppState.tathbeetState && AppState.tathbeetState.consolidationCompletedDate) || localStorage.getItem('seraj_consolidation_completed_date') || '',
      consolidationCompletedSurah: (AppState.surahConfig && AppState.surahConfig.consolidationCompletedSurah) || (AppState.tathbeetState && AppState.tathbeetState.consolidationCompletedSurah) || localStorage.getItem('seraj_consolidation_completed_surah') || '',
      startDate: (document.getElementById('quarterFromDate') && document.getElementById('quarterFromDate').value) || (AppState.tathbeetState && AppState.tathbeetState.startDate) || '',
      endDate: (document.getElementById('quarterToDate') && document.getElementById('quarterToDate').value) || (AppState.tathbeetState && AppState.tathbeetState.endDate) || '',
      quartersProgress: {}
    };

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('quarter_progress_')) {
          const subKey = k.substring('quarter_progress_'.length);
          try {
            tathbeetState.quartersProgress[subKey] = JSON.parse(localStorage.getItem(k));
          } catch (_) { }
        }
      }
    } catch (_) { }

    if (AppState.tathbeetState && AppState.tathbeetState.quartersProgress) {
      tathbeetState.quartersProgress = Object.assign({}, AppState.tathbeetState.quartersProgress, tathbeetState.quartersProgress);
    }
    AppState.tathbeetState = tathbeetState;

    let userProfile = null;
    try {
      const profStr = localStorage.getItem('tibyan_user_profile');
      if (profStr) {
        userProfile = JSON.parse(profStr);
        if (userProfile && typeof userProfile === 'object') {
          if (!userProfile.schedule) userProfile.schedule = {};
          userProfile.schedule.reviewDirection = getReviewDirection();
          userProfile.schedule.activeCycleDay = AppState.activeCycleDay || 1;
        }
      }
    } catch (_) { }

    const customTasksSnapshot = saveCustomDailyTasksToStorage(getCustomDailyTasks());

    if (window.quranStorage && typeof window.quranStorage.saveData === 'function') {
      await window.quranStorage.saveData({
        activeCycleDay: AppState.activeCycleDay,
        cycleAnchor: AppState.cycleAnchor,
        prevSurahAnchor: AppState.prevSurahAnchor,
        totalCycleDays: getCycleDaysCount(),
        reviewSystemMode: AppState.reviewSystemMode || 'dual',
        reviewDirection: getReviewDirection(),
        reverseMemorizationOrder: !!AppState.reverseMemorizationOrder,
        surahConfig: AppState.surahConfig,
        tenDaySchedule: AppState.tenDaySchedule,
        weeklySchedule: AppState.weeklySchedule,
        dailyLogs: AppState.dailyLogs,
        completedSurahs: AppState.completedSurahs,
        urgentExamPlan: AppState.urgentExamPlan,
        tathbeetState: tathbeetState,
        isConsolidationMode: !!AppState.isConsolidationMode,
        userProfile: userProfile,
        reviewPathType: AppState.reviewPathType,
        manualConsolidations: AppState.manualConsolidations || [],
        planConfig: AppState.planConfig,
        customDailyTasks: customTasksSnapshot,
        ayahBookmarks: AppState.ayahBookmarks || {},
        flaggedAyahs: AppState.flaggedAyahs || [],
        ayahNotes: AppState.ayahNotes || {},
        ayahHighlights: AppState.ayahHighlights || {},
        wordHighlights: AppState.wordHighlights || {},
        pageNotes: AppState.pageNotes || {},
        lastMushafPage: curMushafPage
      });
    }
    if (typeof scheduleNotificationRefresh === 'function') {
      scheduleNotificationRefresh();
    }
  }
  window.persistState = persistState;

  function showToast(message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 2400);
  }

  // --- RENDER FUNCTIONS ---



  let _advancingSurahCons = false;

  function resolveSurahByNameOrId(surahNameOrId) {
    const list = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    if (!list.length) return null;
    if (typeof surahNameOrId === 'number' || /^\d+$/.test(String(surahNameOrId || '').trim())) {
      const idNum = parseInt(surahNameOrId, 10);
      return list.find(s => s.id === idNum) || null;
    }
    const clean = String(surahNameOrId || '').replace(/^سورة\s+/, '').trim();
    return list.find(s => s.name === clean) || null;
  }
  window.resolveSurahByNameOrId = resolveSurahByNameOrId;

  function getSurahTathbeetQuarters(surahNameOrId) {
    const sObj = resolveSurahByNameOrId(surahNameOrId) || { id: 8, name: 'الأنفال', verses: 75 };
    const sId = sObj.id;
    const totalVerses = sObj.verses || 75;
    const dict = (typeof QURAN_SURAH_QUARTERS !== 'undefined') ? QURAN_SURAH_QUARTERS : (window.QURAN_SURAH_QUARTERS || {});
    const canonical = dict[sId] || [];

    if (canonical.length > 0) {
      return canonical.map((item, i) => ({
        num: i + 1,
        canonicalNum: i + 1,
        title: `الربع ${i + 1}`,
        fromAyah: item[0],
        toAyah: item[1],
        fromPage: item[2] || null,
        toPage: item[3] || null,
        surahId: sId
      }));
    }

    const partsCount = Math.max(1, Math.min(9, Math.ceil(totalVerses / 15)));
    const perPart = Math.ceil(totalVerses / partsCount);
    const quarters = [];
    let curFrom = 1;
    for (let i = 1; i <= partsCount; i++) {
      const curTo = Math.min(totalVerses, curFrom + perPart - 1);
      quarters.push({
        num: i,
        canonicalNum: i,
        title: `الربع ${i}`,
        fromAyah: curFrom,
        toAyah: curTo,
        fromPage: null,
        toPage: null,
        surahId: sId
      });
      curFrom = curTo + 1;
      if (curFrom > totalVerses) break;
    }
    return quarters;
  }
  window.getSurahTathbeetQuarters = getSurahTathbeetQuarters;

  function getQuarterItemProgress(surahId, fromA, toA) {
    const key = `quarter_progress_${surahId}_${fromA}_${toA}`;
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    } catch (_) { }
    const subKey = `${surahId}_${fromA}_${toA}`;
    if (AppState.tathbeetState && AppState.tathbeetState.quartersProgress && AppState.tathbeetState.quartersProgress[subKey]) {
      return Object.assign({ heardFirstTime: false, recordedRecitation: false, repetitionCount: 0 }, AppState.tathbeetState.quartersProgress[subKey]);
    }
    return {
      heardFirstTime: false,
      recordedRecitation: false,
      repetitionCount: 0
    };
  }
  window.getQuarterItemProgress = getQuarterItemProgress;

  function saveQuarterItemProgress(surahId, fromA, toA, data) {
    const key = `quarter_progress_${surahId}_${fromA}_${toA}`;
    const subKey = `${surahId}_${fromA}_${toA}`;
    const cleanData = {
      heardFirstTime: !!(data && data.heardFirstTime),
      recordedRecitation: !!(data && data.recordedRecitation),
      repetitionCount: Math.max(0, Math.min(7, parseInt(data && data.repetitionCount, 10) || 0))
    };
    try {
      localStorage.setItem(key, JSON.stringify(cleanData));
    } catch (_) { }
    if (!AppState.tathbeetState) {
      AppState.tathbeetState = { activeSurah: null, isCleared: false, isConsolidationMode: !!AppState.isConsolidationMode, quartersProgress: {} };
    }
    if (!AppState.tathbeetState.quartersProgress) {
      AppState.tathbeetState.quartersProgress = {};
    }
    AppState.tathbeetState.quartersProgress[subKey] = cleanData;
    return cleanData;
  }
  window.saveQuarterItemProgress = saveQuarterItemProgress;

  // دالة فحص موحدة لما إذا كان وضع تثبيت السورة المعزول مفعلاً حالياً
  function isTathbeetActive() {
    return !!AppState.isConsolidationMode;
  }
  window.isTathbeetActive = isTathbeetActive;

  // استرجاع اسم السورة المفعّلة حالياً في مسار التثبيت
  function getActiveTathbeetSurahName() {
    try {
      if (AppState.isConsolidationMode && AppState.surahConfig && AppState.surahConfig.name) {
        return AppState.surahConfig.name;
      }

      const savedActiveSurah = (localStorage.getItem('seraj_active_tathbeet_surah') || (AppState.tathbeetState && AppState.tathbeetState.activeSurah) || '').trim();
      if (savedActiveSurah) return savedActiveSurah;
      if (localStorage.getItem('seraj_tathbeet_cleared') === 'true' || (AppState.tathbeetState && AppState.tathbeetState.isCleared)) return null;

      if (AppState.surahConfig && AppState.surahConfig.name) {
        return AppState.surahConfig.name;
      }
    } catch (_) { }

    return (AppState.surahConfig && AppState.surahConfig.name) || 'الفاتحة';
  }
  window.getActiveTathbeetSurahName = getActiveTathbeetSurahName;

  // دالة حساب تقدم التثبيت بالأرباع للسورة المحددة بدقة
  function getSurahTathbeetProgress(surahName) {
    const sName = surahName || (AppState.surahConfig && AppState.surahConfig.name) || 'الأنفال';
    const sObj = resolveSurahByNameOrId(sName);
    const sId = sObj ? sObj.id : 8;
    const quarters = getSurahTathbeetQuarters(sId);

    const totalQuarters = quarters.length;
    let completedQuarters = 0;
    let totalScore = 0; // مجموع النقاط الجزئية (سماع + تسجيل + 7 تكرارات)
    const maxScore = Math.max(1, totalQuarters * 3);

    quarters.forEach(q => {
      const prog = getQuarterItemProgress(sId, q.fromAyah, q.toAyah);
      let qScore = 0;
      if (prog) {
        if (prog.heardFirstTime) qScore += 1;
        if (prog.recordedRecitation) qScore += 1;
        const rep = parseInt(prog.repetitionCount, 10) || 0;
        if (rep >= 7) {
          qScore += 1;
        } else if (rep > 0) {
          qScore += (rep / 7);
        }

        if (prog.heardFirstTime && prog.recordedRecitation && rep >= 7) {
          completedQuarters++;
        }
      }
      totalScore += qScore;
    });

    const percent = Math.min(100, Math.round((totalScore / maxScore) * 1000) / 10);
    return {
      surahName: sObj ? sObj.name : sName,
      surahId: sId,
      totalQuarters,
      completedQuarters,
      totalScore,
      percent,
      isFinished: (totalQuarters > 0 && completedQuarters === totalQuarters),
      quarters
    };
  }
  window.getSurahTathbeetProgress = getSurahTathbeetProgress;

  function isReadyForConsolidationStatus(status) {
    return status === 'ready_for_consolidation' || status === 'ready_for_tathbeet' || status === 'completed_tathbeet';
  }

  function syncPhaseLocalStorage(surahName, memDate, consDate, consSurah) {
    try {
      if (memDate) localStorage.setItem('seraj_surah_memorized_date', memDate);
      else localStorage.removeItem('seraj_surah_memorized_date');

      if (consDate) localStorage.setItem('seraj_consolidation_completed_date', consDate);
      else localStorage.removeItem('seraj_consolidation_completed_date');

      if (consSurah) localStorage.setItem('seraj_consolidation_completed_surah', consSurah);
      else localStorage.removeItem('seraj_consolidation_completed_surah');

      if (surahName && memDate) {
        localStorage.setItem('seraj_active_tathbeet_surah', surahName);
      }
    } catch (_) { }
  }

  // تفعيل وضع تثبيت السورة المعزول (يُستدعى تلقائياً في اليوم التالي أو اختيارياً بالزر)
  function activateConsolidationModeForSurah(targetSurahName, options = {}) {
    const { silent = false } = options;
    const curConfig = AppState.surahConfig || defaultSurahConfig();
    const curSurahObj = resolveSurahByNameOrId(targetSurahName || curConfig.name || 'الأنفال') || { id: 8, name: 'الأنفال', verses: 75, startPage: 177 };
    const curSurahName = curSurahObj.name;
    const curSurahId = curSurahObj.id;
    const curVerse = parseInt(curConfig.currentVerse, 10) || 0;
    const totVerses = parseInt(curConfig.totalVerses, 10) || curSurahObj.verses || 0;

    if (totVerses <= 0 || curVerse < totVerses) {
      if (!silent && typeof showToast === 'function') {
        showToast('أكمل حفظ جميع آيات السورة أولاً قبل بدء التثبيت');
      }
      return false;
    }

    if (!AppState.surahConfig) AppState.surahConfig = defaultSurahConfig();
    AppState.surahConfig.status = 'ready_for_consolidation';
    AppState.surahConfig.consolidationPausedManual = false;
    AppState.isConsolidationMode = true;

    const memDate = AppState.surahConfig.surahMemorizedDate || getTodayDateString();
    AppState.surahConfig.surahMemorizedDate = memDate;

    if (!AppState.tathbeetState) AppState.tathbeetState = {};
    AppState.tathbeetState.activeSurah = curSurahName;
    AppState.tathbeetState.isCleared = false;
    AppState.tathbeetState.isConsolidationMode = true;
    AppState.tathbeetState.surahMemorizedDate = memDate;

    try {
      localStorage.removeItem('seraj_tathbeet_cleared');
      localStorage.setItem('seraj_active_tathbeet_surah', curSurahName);
      localStorage.setItem('seraj_quarter_consolidation_surah_id', String(curSurahId));
      localStorage.setItem('seraj_tathbeet_mode', 'true');
      localStorage.setItem('seraj_surah_memorized_date', memDate);
    } catch (_) { }

    const todayLog = getCurrentDailyLog();
    if (todayLog) {
      todayLog.isConsolidationSession = true;
      todayLog.consolidationSurahName = curSurahName;
    }

    let profile = null;
    try { profile = JSON.parse(localStorage.getItem('tibyan_user_profile')); } catch (_) { }
    if (profile && profile.currentTarget) {
      profile.currentTarget.surahId = curSurahId;
      profile.currentTarget.currentVerse = totVerses;
      profile.currentTarget.status = 'ready_for_tathbeet';
      profile.currentTarget.surahMemorizedDate = memDate;
      try {
        localStorage.setItem('tibyan_user_profile', JSON.stringify(profile));
        if (window.quranStorage && window.quranStorage.uid) {
          localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(profile));
        }
      } catch (_) { }
      if (typeof window.applyProfileToAppState === 'function') {
        const preservedStatus = AppState.surahConfig.status;
        const preservedConsDate = AppState.surahConfig.consolidationCompletedDate || null;
        const preservedConsSurah = AppState.surahConfig.consolidationCompletedSurah || null;
        window.applyProfileToAppState(profile);
        if (AppState.surahConfig) {
          AppState.surahConfig.status = preservedStatus;
          AppState.surahConfig.surahMemorizedDate = memDate;
          AppState.surahConfig.consolidationCompletedDate = preservedConsDate;
          AppState.surahConfig.consolidationCompletedSurah = preservedConsSurah;
          AppState.surahConfig.consolidationPausedManual = false;
        }
      }
    }

    if (!silent) {
      persistState();
      renderAll();
      if (typeof showToast === 'function') showToast(`بدأنا تثبيت سورة ${curSurahName}`);
    }
    return true;
  }

  // إتمام الانتقال إلى السورة التالية وإعادة إظهار مهام الحفظ العادية (يُستدعى تلقائياً في اليوم التالي)
  function finalizeSurahAdvanceToNextSurah(completedSurahName, options = {}) {
    const { silent = true } = options;
    const rawName = completedSurahName || getActiveTathbeetSurahName() || (AppState.surahConfig && AppState.surahConfig.name) || 'الفاتحة';
    const sObj = resolveSurahByNameOrId(rawName);
    const sName = sObj ? sObj.name : rawName;
    const sVerses = sObj ? sObj.verses : (parseInt(AppState.surahConfig && AppState.surahConfig.totalVerses, 10) || 0);

    if (!Array.isArray(AppState.completedSurahs)) AppState.completedSurahs = [];
    const alreadyDone = AppState.completedSurahs.some(x => (typeof x === 'string' ? x : x && x.name) === sName);
    if (!alreadyDone && sName) {
      AppState.completedSurahs.push({
        name: sName,
        totalVerses: sVerses,
        completedOn: AppState.selectedDate || getTodayDateString()
      });
    }

    AppState.isConsolidationMode = false;
    try {
      localStorage.removeItem('seraj_tathbeet_mode');
      localStorage.removeItem('seraj_active_tathbeet_surah');
      localStorage.removeItem('seraj_surah_memorized_date');
      localStorage.removeItem('seraj_consolidation_completed_date');
      localStorage.removeItem('seraj_consolidation_completed_surah');
      localStorage.setItem('seraj_tathbeet_cleared', 'true');
    } catch (_) { }

    if (!AppState.tathbeetState) AppState.tathbeetState = {};
    AppState.tathbeetState.isConsolidationMode = false;
    AppState.tathbeetState.isCleared = true;
    AppState.tathbeetState.activeSurah = null;
    AppState.tathbeetState.surahMemorizedDate = '';
    AppState.tathbeetState.consolidationCompletedDate = '';
    AppState.tathbeetState.consolidationCompletedSurah = '';

    const normalizeCleanName = (nm) => String(nm || '').replace(/^سورة\s+/, '').trim();
    const curConfigName = AppState.surahConfig && AppState.surahConfig.name;
    const shouldAdvanceCard = (!curConfigName || normalizeCleanName(curConfigName) === normalizeCleanName(sName));
    const nextSurahObj = getNextSurahInfo(sName);

    if (shouldAdvanceCard && nextSurahObj) {
      if (!AppState.surahConfig) AppState.surahConfig = defaultSurahConfig();
      AppState.surahConfig.previousSurah = sName;
      AppState.surahConfig.name = nextSurahObj.name;
      AppState.surahConfig.totalVerses = nextSurahObj.verses;
      AppState.surahConfig.currentVerse = 0;
      AppState.surahConfig.status = 'new';
      AppState.surahConfig.surahMemorizedDate = null;
      AppState.surahConfig.consolidationCompletedDate = null;
      AppState.surahConfig.consolidationCompletedSurah = null;
      AppState.surahConfig.consolidationPausedManual = false;
    } else if (shouldAdvanceCard && !nextSurahObj) {
      if (AppState.surahConfig) {
        AppState.surahConfig.status = 'consolidated';
        AppState.surahConfig.consolidationCompletedDate = null;
        AppState.surahConfig.consolidationCompletedSurah = null;
        AppState.surahConfig.consolidationPausedManual = false;
      }
    } else if (AppState.surahConfig) {
      AppState.surahConfig.consolidationCompletedDate = null;
      AppState.surahConfig.consolidationCompletedSurah = null;
    }

    let prof = null;
    try {
      const profStr = localStorage.getItem('tibyan_user_profile');
      if (profStr) prof = JSON.parse(profStr);
    } catch (_) { }

    if (prof) {
      if (shouldAdvanceCard && nextSurahObj && prof.currentTarget) {
        prof.currentTarget.surahId = nextSurahObj.id;
        prof.currentTarget.currentVerse = 0;
        prof.currentTarget.status = 'new';
        prof.currentTarget.surahMemorizedDate = null;
        prof.currentTarget.consolidationCompletedDate = null;
        if (nextSurahObj.startPage) prof.currentTarget.page = nextSurahObj.startPage;
      } else if (prof.currentTarget) {
        prof.currentTarget.consolidationCompletedDate = null;
      }
      try {
        localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
        if (window.quranStorage && window.quranStorage.uid) {
          localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
        }
      } catch (_) { }
      if (typeof window.applyProfileToAppState === 'function') {
        window.applyProfileToAppState(prof);
      }
      if (shouldAdvanceCard && nextSurahObj && AppState.surahConfig) {
        AppState.surahConfig.previousSurah = sName;
        AppState.surahConfig.surahMemorizedDate = null;
        AppState.surahConfig.consolidationCompletedDate = null;
        AppState.surahConfig.consolidationCompletedSurah = null;
        AppState.surahConfig.consolidationPausedManual = false;
      } else if (shouldAdvanceCard && !nextSurahObj && AppState.surahConfig) {
        AppState.surahConfig.status = 'consolidated';
      }
    } else if (typeof refreshDynamicReviewPlanFromAppState === 'function') {
      refreshDynamicReviewPlanFromAppState();
    }

    if (!silent) {
      persistState();
      renderAll();
      if (typeof window.renderQuarterConsolidationUI === 'function') window.renderQuarterConsolidationUI();
      if (typeof populateSettingsForm === 'function') populateSettingsForm();
      if (typeof initUnifiedPlanSettings === 'function') initUnifiedPlanSettings();
    }
    return true;
  }

  let _runningDailyPhaseSync = false;
  // فحص الانتقال التلقائي عند فتح التطبيق أو تغيير اليوم في شريط الأيام
  function checkAutoDayTransitions(targetDateStr) {
    if (_runningDailyPhaseSync) return false;
    _runningDailyPhaseSync = true;
    let changed = false;
    try {
      const realTodayStr = getTodayDateString();
      const baseTarget = String(targetDateStr || AppState.selectedDate || realTodayStr).trim() || realTodayStr;
      const effectiveDateStr = (baseTarget >= realTodayStr)
        ? baseTarget
        : ((AppState.selectedDate && AppState.selectedDate > realTodayStr) ? AppState.selectedDate : realTodayStr);

      const c = AppState.surahConfig;
      const ts = AppState.tathbeetState;

      // 1. الانتقال للسورة الجديدة في اليوم التالي لإتمام تثبيت السورة بالكامل
      let storedConsDate = '';
      let storedConsSurah = '';
      let storedMemDate = '';
      try {
        storedConsDate = localStorage.getItem('seraj_consolidation_completed_date') || '';
        storedConsSurah = localStorage.getItem('seraj_consolidation_completed_surah') || '';
        storedMemDate = localStorage.getItem('seraj_surah_memorized_date') || '';
      } catch (_) { }

      let consDoneDate = String((c && c.consolidationCompletedDate) || (ts && ts.consolidationCompletedDate) || storedConsDate || '').trim();
      let consDoneSurah = String((c && c.consolidationCompletedSurah) || (ts && ts.consolidationCompletedSurah) || storedConsSurah || getActiveTathbeetSurahName() || (c && c.name) || '').trim();

      if (AppState.isConsolidationMode && consDoneSurah) {
        const tProgCheck = getSurahTathbeetProgress(consDoneSurah);
        if (tProgCheck && tProgCheck.isFinished) {
          if (!consDoneDate) {
            const logs = AppState.dailyLogs || {};
            const completedLogDates = Object.keys(logs).filter(d => {
              const lg = logs[d];
              return lg && lg.isConsolidationSession && lg.consolidationSnapshot && lg.consolidationSnapshot.percent >= 100;
            }).sort();
            consDoneDate = completedLogDates.length ? completedLogDates[completedLogDates.length - 1] : realTodayStr;
          }
          if (effectiveDateStr <= consDoneDate && c) {
            if (c.status !== 'consolidation_completed' || !c.consolidationCompletedDate) {
              c.status = 'consolidation_completed';
              c.consolidationCompletedDate = consDoneDate;
              c.consolidationCompletedSurah = tProgCheck.surahName;
            }
          }
        }
      }

      const isConsCompletedState = !!(consDoneDate || (c && c.status === 'consolidation_completed'));
      if (isConsCompletedState && consDoneDate && effectiveDateStr > consDoneDate) {
        finalizeSurahAdvanceToNextSurah(consDoneSurah, { silent: true });
        changed = true;
      }

      // 2. الانتقال إلى وضع تثبيت السورة بالأرباع في اليوم التالي لإتمام حفظ السورة 100%
      const refreshedC = AppState.surahConfig;
      const refreshedTs = AppState.tathbeetState;
      const tot = Math.max(0, parseInt(refreshedC && refreshedC.totalVerses, 10) || 0);
      const cur = tot > 0 ? Math.min(tot, Math.max(0, parseInt(refreshedC && refreshedC.currentVerse, 10) || 0)) : 0;
      const memDate = String((refreshedC && refreshedC.surahMemorizedDate) || (refreshedTs && refreshedTs.surahMemorizedDate) || storedMemDate || '').trim();

      if (
        !AppState.isConsolidationMode &&
        refreshedC &&
        !refreshedC.consolidationPausedManual &&
        !refreshedC.consolidationCompletedDate &&
        refreshedC.status !== 'consolidation_completed' &&
        tot > 0 &&
        cur === tot &&
        isReadyForConsolidationStatus(refreshedC.status) &&
        memDate &&
        effectiveDateStr > memDate
      ) {
        if (activateConsolidationModeForSurah(refreshedC.name, { silent: true })) {
          changed = true;
        }
      }

      if (changed) {
        persistState();
        if (typeof window.renderQuarterConsolidationUI === 'function') window.renderQuarterConsolidationUI();
        if (typeof populateSettingsForm === 'function') populateSettingsForm();
        if (typeof initUnifiedPlanSettings === 'function') initUnifiedPlanSettings();
      }
    } finally {
      _runningDailyPhaseSync = false;
    }
    return changed;
  }
  const syncDailyPhaseTransitions = checkAutoDayTransitions;
  window.checkAutoDayTransitions = checkAutoDayTransitions;

  // إتمام تثبيت السورة وتسجيل تاريخ الإتمام للانتقال للسورة الجديدة في اليوم التالي
  function completeSurahConsolidationAndAdvance(surahIdOrName) {
    if (_advancingSurahCons) return false;
    _advancingSurahCons = true;
    try {
      const targetName = surahIdOrName || getActiveTathbeetSurahName() || (AppState.surahConfig && AppState.surahConfig.name);
      const sObj = resolveSurahByNameOrId(targetName);
      const sName = sObj ? sObj.name : ((AppState.surahConfig && AppState.surahConfig.name) || 'السورة');
      const sVerses = sObj ? sObj.verses : (parseInt(AppState.surahConfig && AppState.surahConfig.totalVerses, 10) || 0);
      const quarters = getSurahTathbeetQuarters(sObj ? sObj.id : sName);
      const todayDateStr = getTodayDateString();

      // 1. تسجيل السورة ضمن السور المكتملة وتضمينها في المراجعة
      if (!Array.isArray(AppState.completedSurahs)) AppState.completedSurahs = [];
      const alreadyDone = AppState.completedSurahs.some(x => (typeof x === 'string' ? x : x && x.name) === sName);
      if (!alreadyDone) {
        AppState.completedSurahs.push({
          name: sName,
          totalVerses: sVerses,
          completedOn: AppState.selectedDate || todayDateStr
        });
      }

      // 2. تثبيت إنجاز اليوم لإبقاء بطاقة التثبيت والمهام ظاهرة ومكتملة 100% طوال اليوم الحالي
      const todayLog = getCurrentDailyLog();
      if (todayLog) {
        todayLog.isConsolidationSession = true;
        todayLog.consolidationSurahName = sName;
        todayLog.consolidationSnapshot = {
          completed: quarters.length,
          total: quarters.length,
          percent: 100
        };
        todayLog._notifiedCompletion = true;
      }

      const curConfigName = AppState.surahConfig && AppState.surahConfig.name;
      const isActiveTrackConsolidation = !!(AppState.isConsolidationMode || !curConfigName || curConfigName === sName);
      const nextSurahObj = getNextSurahInfo(sName);

      if (isActiveTrackConsolidation) {
        if (!AppState.surahConfig) AppState.surahConfig = defaultSurahConfig();
        AppState.isConsolidationMode = true;
        AppState.surahConfig.status = 'consolidation_completed';
        AppState.surahConfig.consolidationCompletedDate = todayDateStr;
        AppState.surahConfig.consolidationCompletedSurah = sName;
        AppState.surahConfig.consolidationPausedManual = false;

        if (!AppState.tathbeetState) AppState.tathbeetState = {};
        AppState.tathbeetState.activeSurah = sName;
        AppState.tathbeetState.isCleared = false;
        AppState.tathbeetState.isConsolidationMode = true;
        AppState.tathbeetState.consolidationCompletedDate = todayDateStr;
        AppState.tathbeetState.consolidationCompletedSurah = sName;

        try {
          localStorage.removeItem('seraj_tathbeet_cleared');
          localStorage.setItem('seraj_tathbeet_mode', 'true');
          localStorage.setItem('seraj_active_tathbeet_surah', sName);
          localStorage.setItem('seraj_consolidation_completed_date', todayDateStr);
          localStorage.setItem('seraj_consolidation_completed_surah', sName);
        } catch (_) { }

        try {
          const profStr = localStorage.getItem('tibyan_user_profile');
          if (profStr) {
            const prof = JSON.parse(profStr);
            if (prof && prof.currentTarget) {
              prof.currentTarget.consolidationCompletedDate = todayDateStr;
              localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
              if (window.quranStorage && window.quranStorage.uid) {
                localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
              }
            }
          }
        } catch (_) { }
      }

      if (typeof refreshDynamicReviewPlanFromAppState === 'function') {
        refreshDynamicReviewPlanFromAppState();
      }

      persistState();
      renderAll();
      if (typeof window.renderQuarterConsolidationUI === 'function') {
        window.renderQuarterConsolidationUI();
      }
      if (typeof populateSettingsForm === 'function') populateSettingsForm();
      if (typeof initUnifiedPlanSettings === 'function') initUnifiedPlanSettings();

      showToast(
        nextSurahObj
          ? `عاش، تمّيت تثبيت سورة ${sName} كامل — وبنبدأ السورة الجديدة بكرة بإذن الله`
          : `عاش، تمّيت تثبيت سورة ${sName} كامل بفضل الله`
      );
      return true;
    } finally {
      _advancingSurahCons = false;
    }
  }
  window.completeSurahConsolidationAndAdvance = completeSurahConsolidationAndAdvance;

  // 1. Render Current Surah Card (بطاقة المسار النشط الوحيدة)
  function renderSurahCard() {
    const config = AppState.surahConfig || defaultSurahConfig();
    const cardEl = document.getElementById('normalSurahCard');
    const nameEl = document.getElementById('currentSurahName');
    const typeLabelEl = document.getElementById('currentSurahTypeLabel');
    const percentEl = document.getElementById('currentSurahPercent');
    const ratioEl = document.getElementById('currentSurahRatio');
    const fillEl = document.getElementById('currentSurahFill');
    const statusTextEl = document.getElementById('currentSurahStatusText');
    const quickButtonsRow = document.getElementById('surahVerseStepButtons');
    const exitConsWrap = document.getElementById('surahExitConsWrap');
    const phaseNoticeEl = document.getElementById('surahPhaseNotice');
    const completionRow = document.getElementById('surahCompletionActionsRow');
    const btnGoToCons = document.getElementById('btnGoToConsolidation');

    if (!nameEl) return;

    const todayDateStr = getTodayDateString();
    const isConsMode = !!AppState.isConsolidationMode;
    document.body.classList.toggle('is-consolidation-mode', isConsMode);
    document.body.classList.toggle('tathbeet-active-mode', isConsMode);
    if (cardEl) cardEl.classList.toggle('is-consolidating', isConsMode);

    const setConsolidationBtnVisible = (visible) => {
      if (completionRow) {
        completionRow.hidden = !visible;
        if (visible) completionRow.removeAttribute('hidden');
        else completionRow.setAttribute('hidden', '');
        completionRow.classList.toggle('hidden', !visible);
        completionRow.style.display = visible ? 'flex' : 'none';
        completionRow.style.borderTop = visible ? '' : 'none';
        completionRow.style.marginTop = visible ? '' : '0';
        completionRow.style.paddingTop = visible ? '' : '0';
      }
      if (btnGoToCons) {
        btnGoToCons.hidden = !visible;
        if (visible) btnGoToCons.removeAttribute('hidden');
        else btnGoToCons.setAttribute('hidden', '');
        btnGoToCons.classList.toggle('hidden', !visible);
        btnGoToCons.style.display = visible ? 'inline-flex' : 'none';
      }
    };

    const setPhaseNotice = (message) => {
      if (!phaseNoticeEl) return;
      if (message) {
        phaseNoticeEl.textContent = message;
        phaseNoticeEl.hidden = false;
        phaseNoticeEl.removeAttribute('hidden');
        phaseNoticeEl.classList.remove('hidden');
        phaseNoticeEl.style.display = 'block';
      } else {
        phaseNoticeEl.textContent = '';
        phaseNoticeEl.hidden = true;
        phaseNoticeEl.setAttribute('hidden', '');
        phaseNoticeEl.classList.add('hidden');
        phaseNoticeEl.style.display = 'none';
      }
    };

    if (isConsMode) {
      const tSurahName = getActiveTathbeetSurahName() || config.name || 'البقرة';
      const tProg = getSurahTathbeetProgress(tSurahName);

      if (typeLabelEl) typeLabelEl.textContent = 'وضع تثبيت السورة';
      nameEl.textContent = `سورة ${tProg.surahName}`;
      if (percentEl) percentEl.textContent = `${tProg.percent}%`;
      if (ratioEl) ratioEl.textContent = `${tProg.completedQuarters} من ${tProg.totalQuarters} أرباع`;
      if (fillEl) fillEl.style.width = `${tProg.percent}%`;
      if (statusTextEl) {
        statusTextEl.innerHTML = `سورة ${esc(tProg.surahName)} — تم تثبيت <strong>${tProg.completedQuarters}</strong> من <strong>${tProg.totalQuarters}</strong> أرباع`;
      }
      if (quickButtonsRow) {
        quickButtonsRow.hidden = true;
        quickButtonsRow.style.display = 'none';
      }

      const consDoneDate = String(
        config.consolidationCompletedDate ||
        (AppState.tathbeetState && AppState.tathbeetState.consolidationCompletedDate) ||
        ''
      ).trim();
      const activeViewDateStr = String(AppState.selectedDate || todayDateStr).trim();
      const isConsCompletedToday = !!(
        tProg.isFinished &&
        (config.status === 'consolidation_completed' || (consDoneDate && (todayDateStr === consDoneDate || activeViewDateStr === consDoneDate)))
      );

      if (isConsCompletedToday) {
        const nextSurah = getNextSurahInfo(tProg.surahName);
        setPhaseNotice(
          nextSurah
            ? `عاش، تمّيت تثبيت سورة ${tProg.surahName} كامل — وبنبدأ السورة الجديدة بكرة بإذن الله`
            : `عاش، تمّيت تثبيت سورة ${tProg.surahName} كامل بفضل الله`
        );
        if (exitConsWrap) exitConsWrap.hidden = true;
      } else {
        setPhaseNotice('');
        if (exitConsWrap) exitConsWrap.hidden = false;
      }

      setConsolidationBtnVisible(false);
      return;
    }

    const totalAyahs = Math.max(0, parseInt(config.totalVerses, 10) || 0);
    const savedAyahs = totalAyahs > 0 ? Math.min(totalAyahs, Math.max(0, parseInt(config.currentVerse, 10) || 0)) : 0;
    const percent = totalAyahs > 0 ? Math.min(100, Math.round((savedAyahs / totalAyahs) * 1000) / 10) : 0;
    const sName = config.name || 'البقرة';
    const surahStatus = String(config.status || '').trim();
    const isSurahFullyMemorized = savedAyahs >= totalAyahs && totalAyahs > 0;
    const isFinalSurahAlreadyConsolidated = isSurahFullyMemorized
      && !getNextSurahInfo(sName)
      && !!(AppState.tathbeetState && AppState.tathbeetState.isCleared && getSurahTathbeetProgress(sName).isFinished);
    const canShowConsolidationBtn = isSurahFullyMemorized
      && !isFinalSurahAlreadyConsolidated
      && surahStatus !== 'new'
      && surahStatus !== 'consolidated'
      && surahStatus !== 'finished';

    if (typeLabelEl) typeLabelEl.textContent = 'السورة المقررة';
    nameEl.textContent = `سورة ${sName}`;
    if (percentEl) percentEl.textContent = `${percent}%`;
    if (ratioEl) ratioEl.textContent = `${savedAyahs} من ${totalAyahs} آية`;
    if (fillEl) fillEl.style.width = `${percent}%`;
    if (statusTextEl) {
      statusTextEl.innerHTML = `سورة ${esc(sName)} — تم حفظ <strong>${savedAyahs}</strong> آية`;
    }
    if (quickButtonsRow) {
      quickButtonsRow.hidden = isSurahFullyMemorized;
      quickButtonsRow.style.display = isSurahFullyMemorized ? 'none' : 'flex';
    }
    if (exitConsWrap) exitConsWrap.hidden = true;

    const memDate = String(
      config.surahMemorizedDate ||
      (AppState.tathbeetState && AppState.tathbeetState.surahMemorizedDate) ||
      ''
    ).trim();
    if (canShowConsolidationBtn && memDate && todayDateStr === memDate) {
      setPhaseNotice(`كفو، ختمتِ حفظ سورة ${sName} اليوم — وبنبدأ تثبيتها غيباً بكرة بإذن الله`);
    } else {
      setPhaseNotice('');
    }

    setConsolidationBtnVisible(canShowConsolidationBtn);
  }

  function getNextSurahInfo(currentSurahName) {
    if (typeof QURAN_SURAHS === 'undefined' && typeof window.QURAN_SURAHS === 'undefined') return null;
    const list = (typeof window !== 'undefined' && window.QURAN_SURAHS) || QURAN_SURAHS;
    const curClean = (currentSurahName || '').replace(/^سورة\s+/, '').trim();
    const idx = list.findIndex(s => s.name.replace(/^سورة\s+/, '').trim() === curClean);
    if (idx !== -1) {
      const isReverse = !!AppState.reverseMemorizationOrder;
      if (isReverse) {
        // الحفظ العكسي: من الناس إلى البقرة (سورة الأنفال رقم 8 تنتقل إلى الأعراف رقم 7)
        return (idx - 1 >= 0) ? list[idx - 1] : null;
      } else {
        // الحفظ العادي: من البقرة إلى الناس (سورة الأنفال رقم 8 تنتقل إلى التوبة رقم 9)
        return (idx + 1 < list.length) ? list[idx + 1] : null;
      }
    }
    return null;
  }

  // تجميع حصيلة الأسبوع الشاملة (الحفظ الجديد والمراجعة الدورية)
  function getWeeklyHarvestData(targetDateStr) {
    const baseDateStr = targetDateStr || AppState.selectedDate || getTodayDateString();
    const d = parseDate(baseDateStr);

    // فحص الأيام الستة السابقة ليوم الاختبار (مثلاً من الأحد إلى الجمعة قبل السبت)
    const pastDays = [];
    for (let offset = 6; offset >= 1; offset--) {
      const pastD = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
      const y = pastD.getFullYear();
      const m = String(pastD.getMonth() + 1).padStart(2, '0');
      const day = String(pastD.getDate()).padStart(2, '0');
      pastDays.push(`${y}-${m}-${day}`);
    }

    const surahList = (typeof window !== 'undefined' && window.QURAN_SURAHS) || (typeof QURAN_SURAHS !== 'undefined' ? QURAN_SURAHS : []);
    if (!window._surahByIdCache && surahList.length > 0) {
      const byId = new Map();
      const byName = new Map();
      for (let i = 0; i < surahList.length; i++) {
        const s = surahList[i];
        byId.set(s.id, s);
        byName.set(s.name, s);
      }
      window._surahByIdCache = byId;
      window._surahByNameCache = byName;
    }

    function findSurah(nameOrId) {
      if (!nameOrId) return null;
      if (typeof nameOrId === 'number' || /^\d+$/.test(nameOrId)) {
        const id = parseInt(nameOrId, 10);
        return (window._surahByIdCache && window._surahByIdCache.get(id)) || surahList.find(s => s.id === id) || null;
      }
      const clean = String(nameOrId).replace(/^سورة\s+/, '').trim();
      return (window._surahByNameCache && (window._surahByNameCache.get(clean) || window._surahByNameCache.get(nameOrId)))
        || surahList.find(s => s.name === clean || s.name === nameOrId)
        || null;
    }

    // 1. حصيلة الحفظ الجديد
    const memoBySurah = new Map();
    const memoVersePool = [];

    pastDays.forEach(dateStr => {
      const log = AppState.dailyLogs && AppState.dailyLogs[dateStr];
      if (log && Array.isArray(log.memorization)) {
        log.memorization.forEach(entry => {
          if (!entry || !entry.surah || entry.from === undefined || entry.to === undefined) return;
          const sName = entry.surah.replace(/^سورة\s+/, '').trim();
          const from = Math.min(parseInt(entry.from, 10), parseInt(entry.to, 10));
          const to = Math.max(parseInt(entry.from, 10), parseInt(entry.to, 10));
          if (isNaN(from) || isNaN(to) || from <= 0) return;

          if (!memoBySurah.has(sName)) {
            const surahObj = findSurah(sName);
            memoBySurah.set(sName, { minFrom: from, maxTo: to, surahObj: surahObj });
          } else {
            const item = memoBySurah.get(sName);
            item.minFrom = Math.min(item.minFrom, from);
            item.maxTo = Math.max(item.maxTo, to);
          }
        });
      }
    });

    let memoRangeText = '';
    let memoFallback = false;

    if (memoBySurah.size > 0) {
      const memoParts = [];
      memoBySurah.forEach((val, sName) => {
        let pageText = '';
        if (val.surahObj && typeof window.getAyahPageNumber === 'function') {
          const sPage = window.getAyahPageNumber(val.surahObj.id, val.minFrom);
          const ePage = window.getAyahPageNumber(val.surahObj.id, val.maxTo);
          if (sPage && ePage) {
            pageText = (sPage === ePage) ? ` — صفحة ${sPage}` : ` — صفحات ${sPage} إلى ${ePage}`;
          }
        }
        memoParts.push(`سورة ${sName} من آية ${val.minFrom} إلى آية ${val.maxTo}${pageText}`);

        if (val.surahObj) {
          for (let a = val.minFrom; a <= val.maxTo; a++) {
            memoVersePool.push({
              surahId: val.surahObj.id,
              ayahNum: a,
              surahName: val.surahObj.name,
              maxVerses: val.surahObj.verses
            });
          }
        }
      });
      memoRangeText = memoParts.join(' + ');
    } else {
      memoFallback = true;
      const curSurahName = (AppState.surahConfig && AppState.surahConfig.name) || 'البقرة';
      const curSurahObj = findSurah(curSurahName) || surahList[1] || { id: 2, name: 'البقرة', verses: 286 };
      const curVerse = (AppState.surahConfig && parseInt(AppState.surahConfig.currentVerse, 10)) || 24;
      const sId = curSurahObj.id;
      const maxV = curSurahObj.verses;
      const toV = Math.min(curVerse > 0 ? curVerse : 24, maxV);
      const fromV = Math.max(1, toV - 23);

      let pageText = '';
      if (typeof window.getAyahPageNumber === 'function') {
        const sPage = window.getAyahPageNumber(sId, fromV);
        const ePage = window.getAyahPageNumber(sId, toV);
        if (sPage && ePage) {
          pageText = (sPage === ePage) ? ` — صفحة ${sPage}` : ` — صفحات ${sPage} إلى ${ePage}`;
        }
      }
      memoRangeText = `سورة ${curSurahObj.name} من آية ${fromV} إلى آية ${toV}${pageText}`;

      for (let a = fromV; a <= toV; a++) {
        memoVersePool.push({
          surahId: sId,
          ayahNum: a,
          surahName: curSurahObj.name,
          maxVerses: maxV
        });
      }
    }

    // 2. حصيلة المراجعة الدورية للأسبوع
    const reviewCycleDays = new Set();
    const reviewPortions = [];
    const reviewSurahs = new Set();
    const reviewVersePool = [];

    pastDays.forEach(dateStr => {
      const routine = getRoutineForDate(dateStr);
      const log = AppState.dailyLogs && AppState.dailyLogs[dateStr];
      const isRest = routine && !routine.hasNew && !routine.hasConsolidation && !routine.hasNearReview && !routine.hasDistantReview;
      if (isRest) return;

      const cycleNum = (log && log.cycleDay) || getCycleDayForDate(dateStr);
      if (!cycleNum) return;
      reviewCycleDays.add(cycleNum);

      if (Array.isArray(AppState.tenDaySchedule)) {
        const entry = AppState.tenDaySchedule.find(item => item.day == cycleNum);
        if (entry) {
          if (AppState.reviewSystemMode === 'single') {
            const portion = entry.singleReview || entry.nearReview;
            if (portion && portion !== "غير محدد" && !reviewPortions.includes(portion)) {
              reviewPortions.push(portion);
            }
          } else {
            if (entry.nearReview && entry.nearReview !== "غير محدد" && !reviewPortions.includes(entry.nearReview)) {
              reviewPortions.push(entry.nearReview);
            }
            if (entry.distantReview && entry.distantReview !== "غير محدد" && !reviewPortions.includes(entry.distantReview)) {
              reviewPortions.push(entry.distantReview);
            }
          }
        }
      }
    });

    if (surahList.length > 0) {
      reviewPortions.forEach(text => {
        surahList.forEach(s => {
          if (text.includes(s.name)) {
            reviewSurahs.add(s);
          }
        });
        if (text.includes('جزء عم') || text.includes('جزء 30') || text.includes('الجزء 30') || text.includes('الجزء الثلاثون')) {
          surahList.slice(77).forEach(s => reviewSurahs.add(s));
        }
        if (text.includes('جزء تبارك') || text.includes('جزء 29') || text.includes('الجزء 29')) {
          surahList.slice(66, 77).forEach(s => reviewSurahs.add(s));
        }
        if (text.includes('جزء قد سمع') || text.includes('جزء 28') || text.includes('الجزء 28')) {
          surahList.slice(57, 66).forEach(s => reviewSurahs.add(s));
        }
      });
    }

    if (reviewSurahs.size === 0 && surahList.length > 0) {
      if (Array.isArray(AppState.completedSurahs) && AppState.completedSurahs.length > 0) {
        AppState.completedSurahs.forEach(c => {
          const found = findSurah(c.name);
          if (found) reviewSurahs.add(found);
        });
      } else {
        surahList.slice(0, 3).forEach(s => reviewSurahs.add(s));
      }
    }

    reviewSurahs.forEach(s => {
      const maxV = s.verses;
      for (let a = 1; a <= maxV; a++) {
        reviewVersePool.push({
          surahId: s.id,
          ayahNum: a,
          surahName: s.name,
          maxVerses: maxV
        });
      }
    });

    let reviewRangeText = '';
    if (reviewPortions.length > 0) {
      reviewRangeText = reviewPortions.slice(0, 4).join(' + ');
      if (reviewPortions.length > 4) {
        reviewRangeText += ` (+${reviewPortions.length - 4} مقاطع أخرى)`;
      }
    } else {
      reviewRangeText = 'الأجزاء والسور المقررة في جدول المراجعة الدورية طوال الأسبوع';
    }

    // 3. حصيلة الأسبوع الشاملة
    const allVersePool = [...memoVersePool];
    const seenKeys = new Set(memoVersePool.map(v => `${v.surahId}:${v.ayahNum}`));
    reviewVersePool.forEach(v => {
      const key = `${v.surahId}:${v.ayahNum}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        allVersePool.push(v);
      }
    });

    // نص بطاقة سرد حصيلة حفظ الأسبوع المباشر
    let memoDisplayText = '';
    if (memoBySurah.size > 0) {
      const parts = [];
      memoBySurah.forEach((val, sName) => {
        parts.push(`سورة ${sName} من آية ${val.minFrom} إلى آية ${val.maxTo}`);
      });
      memoDisplayText = `سرد حصيلة حفظ الأسبوع: ${parts.join(' + ')}`;
    } else {
      const curSurahName = (AppState.surahConfig && AppState.surahConfig.name) || 'البقرة';
      const curSurahObj = findSurah(curSurahName) || surahList[1] || { id: 2, name: 'البقرة', verses: 286 };
      const curVerse = (AppState.surahConfig && parseInt(AppState.surahConfig.currentVerse, 10)) || 24;
      const toV = Math.min(curVerse > 0 ? curVerse : 24, curSurahObj.verses);
      const fromV = Math.max(1, toV - 23);
      memoDisplayText = `سرد حصيلة حفظ الأسبوع: سورة ${curSurahObj.name} من آية ${fromV} إلى آية ${toV}`;
    }

    // استخراج أرقام الأجزاء والسور لمراجعة الأسبوع
    const juzNumbers = [];
    reviewPortions.forEach(text => {
      const matches = [...text.matchAll(/(?:الجزء|جزء)\s*(\d+)/g)];
      matches.forEach(m => {
        const num = parseInt(m[1], 10);
        if (num >= 1 && num <= 30 && !juzNumbers.includes(num)) juzNumbers.push(num);
      });
      const plusMatches = [...text.matchAll(/\+\s*(\d+)/g)];
      plusMatches.forEach(m => {
        const num = parseInt(m[1], 10);
        if (num >= 1 && num <= 30 && !juzNumbers.includes(num)) juzNumbers.push(num);
      });
    });

    function getSurahNameForJuz(juzNum, isEnd) {
      if (juzNum === 20) return isEnd ? 'العنكبوت' : 'القصص';
      if (juzNum === 13) return isEnd ? 'يوسف' : 'يوسف';
      if (juzNum === 30) return isEnd ? 'الناس' : 'النبأ';
      if (juzNum === 29) return isEnd ? 'المرسلات' : 'الملك';
      if (juzNum === 28) return isEnd ? 'التحريم' : 'المجادلة';
      const entry = (typeof JUZ_SURAH_MAP !== 'undefined' ? JUZ_SURAH_MAP : []).find(m => m.juz === juzNum);
      if (entry) {
        const sId = isEnd ? entry.to : entry.from;
        const s = surahList.find(x => x.id === sId);
        if (s) return s.name;
      }
      return '';
    }

    let reviewDisplayText = '';
    if (juzNumbers.length > 0) {
      const firstJuz = juzNumbers[0];
      const lastJuz = juzNumbers[juzNumbers.length - 1];
      const s1 = getSurahNameForJuz(firstJuz, false);
      const s2 = getSurahNameForJuz(lastJuz, true);
      if (firstJuz === lastJuz) {
        reviewDisplayText = `سرد مراجعة الأسبوع: الجزء ${firstJuz}${s1 ? ` (سورة ${s1})` : ''}`;
      } else {
        reviewDisplayText = `سرد مراجعة الأسبوع: من الجزء ${firstJuz}${s1 ? ` (سورة ${s1})` : ''} إلى الجزء ${lastJuz}${s2 ? ` (سورة ${s2})` : ''}`;
      }
    } else if (reviewSurahs.size > 0) {
      const arr = Array.from(reviewSurahs);
      const sFirst = arr[0].name;
      const sLast = arr[arr.length - 1].name;
      if (sFirst === sLast) {
        reviewDisplayText = `سرد مراجعة الأسبوع: سورة ${sFirst}`;
      } else {
        reviewDisplayText = `سرد مراجعة الأسبوع: من سورة ${sFirst} إلى سورة ${sLast}`;
      }
    } else {
      reviewDisplayText = 'سرد مراجعة الأسبوع: من الجزء 20 (سورة القصص) إلى الجزء 13 (سورة يوسف)';
    }

    return {
      memoRangeText,
      memoDisplayText,
      memoFallback,
      memoVersePool,
      reviewRangeText,
      reviewDisplayText,
      reviewVersePool,
      allVersePool,
      pastDays
    };
  }

  function updateWeeklyExamCardContent() {
    const harvest = getWeeklyHarvestData(AppState.selectedDate);

    const memoDescEl = document.getElementById('weeklyMemoExamDesc');
    if (memoDescEl) {
      memoDescEl.textContent = harvest.memoDisplayText;
    }

    const reviewDescEl = document.getElementById('weeklyReviewExamDesc');
    if (reviewDescEl) {
      reviewDescEl.textContent = harvest.reviewDisplayText;
    }

    const memoTextEl = document.getElementById('weeklyMemoRangeText');
    const memoFallbackEl = document.getElementById('weeklyMemoFallbackNote');
    if (memoTextEl) {
      memoTextEl.textContent = harvest.memoRangeText;
    }
    if (memoFallbackEl) {
      memoFallbackEl.style.display = harvest.memoFallback ? 'block' : 'none';
    }

    const reviewTextEl = document.getElementById('weeklyReviewRangeText');
    if (reviewTextEl) {
      reviewTextEl.textContent = harvest.reviewRangeText;
    }

    const testScopeDescEl = document.getElementById('weeklyTestScopeRangeDesc');
    if (testScopeDescEl) {
      testScopeDescEl.textContent = harvest.memoDisplayText || harvest.memoRangeText || 'مقرر حفظ الأسبوع';
    }
  }

  window.getWeeklyHarvestData = getWeeklyHarvestData;
  window.updateWeeklyExamCardContent = updateWeeklyExamCardContent;

  // 2. Render Dynamic Section Visibility (حسب خطة الأسبوع والمهام المخصصة)
  function renderDynamicVisibility() {
    const routine = getSelectedDayRoutine();
    const customTasks = getCustomTasksForDay(routine);
    const hasCustomTask = customTasks.length > 0;

    const memoTasks = getCustomDailyTasks('memo');
    const consTasks = getCustomDailyTasks('consolidation');
    const revTasks = getCustomDailyTasks('review');

    const dayMode = getRoutineDayMode(routine);
    const isSardDay = dayMode === 'sard';
    const isTestDay = dayMode === 'test';
    const isRestDay = dayMode === 'rest';
    const isSurahInTathbeet = !!AppState.isConsolidationMode;
    const hasReviewRoutine = !!(routine.hasNearReview || routine.hasDistantReview);
    const hasManualCons = !!(AppState.manualConsolidations && AppState.manualConsolidations.length > 0);

    document.body.classList.toggle('is-consolidation-mode', isSurahInTathbeet);
    document.body.classList.toggle('tathbeet-active-mode', isSurahInTathbeet);

    // بطاقة يوم الراحة (تُخفى إذا فعّل المستخدم وضع تثبيت السورة المعزول)
    const restDayCard = document.getElementById('restDayCard');
    const milestoneCard = document.getElementById('dailyMilestoneCard');

    if (restDayCard) {
      restDayCard.style.display = (isRestDay && !isSurahInTathbeet) ? 'flex' : 'none';
    }
    if (milestoneCard) {
      milestoneCard.style.display = 'none';
    }

    // بطاقة سرد حصيلة الأسبوع (يوم السرد)
    const secWeeklyExam = document.getElementById('sectionWeeklyExamCard');
    if (secWeeklyExam) {
      const showSard = isSardDay && !isRestDay && !isSurahInTathbeet;
      secWeeklyExam.style.display = showSard ? 'block' : 'none';
      if (showSard) {
        updateWeeklyExamCardContent();
      }
    }

    // بطاقة الاختبار الأسبوعي المخصصة (يوم الاختبار — بدلاً من الحفظ الجديد)
    const secWeeklyTest = document.getElementById('sectionWeeklyTestCard');
    if (secWeeklyTest) {
      const showTest = isTestDay && !isRestDay && !isSurahInTathbeet;
      secWeeklyTest.style.display = showTest ? 'block' : 'none';
      if (showTest) {
        updateWeeklyExamCardContent();
      }
    }

    // قسم المهمة المخصصة لليوم (يخفى في أيام الراحة والسرد والاختبار ووضع تثبيت السورة)
    const secCustom = document.getElementById('sectionCustomTaskCard');
    if (secCustom) {
      secCustom.style.display = (hasCustomTask && !isSardDay && !isTestDay && !isRestDay && !isSurahInTathbeet) ? 'block' : 'none';
    }

    // 1. قسم الحفظ الجديد (يخفى في السرد والاختبار والراحة والتثبيت)
    const secNew = document.getElementById('sectionNewMemoCard');
    if (secNew) {
      secNew.style.display = (!isSardDay && !isTestDay && !isRestDay && !isSurahInTathbeet && routine.hasNew && memoTasks.length > 0) ? 'block' : 'none';
    }

    // 2. قسم التثبيت (يظهر حصراً بوضع تثبيت السورة، أو حسب الجدول في الوضع العادي)
    const secCons = document.getElementById('sectionConsolidationCard');
    if (secCons) {
      if (isSurahInTathbeet) {
        secCons.style.display = 'block';
      } else {
        secCons.style.display = (!isSardDay && !isRestDay && routine.hasConsolidation && (consTasks.length > 0 || hasManualCons)) ? 'block' : 'none';
      }
    }

    // 3. قسم المراجعة الدورية (يُخفى مؤقتاً في وضع تثبيت السورة المعزول)
    const secPeriodic = document.getElementById('sectionPeriodicCard');
    if (secPeriodic) {
      secPeriodic.style.display = (!isSardDay && !isRestDay && !isSurahInTathbeet && hasReviewRoutine && revTasks.length > 0) ? 'block' : 'none';
    }
  }

  // 3. Render Audio Recordings with Delete Option
  function renderAudioSlots() {
    const container = document.getElementById('audioSlotsContainer');
    if (!container) return;
    container.innerHTML = '';

    [0, 1, 2].forEach(slotIdx => {
      const audioUrl = (window.quranRecorder && typeof window.quranRecorder.getRecording === 'function')
        ? window.quranRecorder.getRecording(slotIdx)
        : null;
      if (audioUrl) {
        const slotRow = document.createElement('div');
        slotRow.className = 'audio-slot-item';
        slotRow.id = `audioPlaybackSlot_${slotIdx}`;
        slotRow.innerHTML = `
          <div class="audio-slot-left">
            <span>التسجيل ${slotIdx + 1}:</span>
            <audio controls src="${audioUrl}"></audio>
          </div>
          <button type="button" class="btn-delete-audio" data-slot="${slotIdx}" title="حذف التسجيل" aria-label="حذف التسجيل">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              <line x1="10" y1="11" x2="10" y2="17"></line>
              <line x1="14" y1="11" x2="14" y2="17"></line>
            </svg>
          </button>
        `;

        slotRow.querySelector('.btn-delete-audio').addEventListener('click', () => {
          triggerHaptic(20);
          window.quranRecorder.deleteRecording(slotIdx);
          const log = getCurrentDailyLog();
          log.audioRecordingChecks[slotIdx] = false;
          persistState();
          renderDailyChecklist();
          renderAudioSlots();
          showToast(`شِلنا التسجيل ${slotIdx + 1}`);
        });

        container.appendChild(slotRow);
      }
    });
  }

  // 4. Render Daily Checkboxes and Counters

  function renderManualConsolidations() {
    const container = document.getElementById('manualConsolidationContainer');
    if (!container) return;
    if (AppState.isConsolidationMode || !AppState.manualConsolidations || AppState.manualConsolidations.length === 0) {
      container.hidden = true;
      container.setAttribute('hidden', '');
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }
    container.hidden = false;
    container.removeAttribute('hidden');
    container.style.display = 'block';
    container.innerHTML = AppState.manualConsolidations.map(item => `
      <div class="check-row-item review-portion-card" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; border:1px solid var(--border-light); border-radius:8px; padding:8px 12px; background:var(--bg-subtle);">
        <div class="check-row-left">
            <span style="font-size:0.85rem; font-weight:400; color:var(--text-main);">${esc(item.text)}</span>
        </div>
        <div class="action-buttons-group" style="display:flex; gap:6px;">
            <button type="button" class="btn-remove-consolidation" data-id="${item.id}" style="padding:4px 10px; background:#bbf7d0; color:#166534; border:1px solid #86efac; border-radius:6px; cursor:pointer; font-size:0.8rem; font-weight:400;">تم</button>
        </div>
      </div>
    `).join('');
  }

  function renderCustomTasks(log) {
    const container = document.getElementById('customTasksList');
    if (!container) return;
    const routine = getSelectedDayRoutine();
    const secCustom = document.getElementById('sectionCustomTaskCard');

    // إخفاء وتفريغ القسم في أيام الراحة والسرد والاختبار
    const dayMode = getRoutineDayMode(routine);
    if (dayMode === 'rest' || dayMode === 'sard' || dayMode === 'test') {
      container.innerHTML = '';
      if (secCustom) secCustom.style.display = 'none';
      return;
    }

    const customTasks = getCustomTasksForDay(routine);
    if (customTasks.length === 0) {
      container.innerHTML = '';
      if (secCustom) secCustom.style.display = 'none';
      return;
    }

    const cTasks = log.customTasks || {};
    container.innerHTML = customTasks.map((task, idx) => {
      const isDone = Boolean(cTasks[task]);
      return `
        <div class="check-row-item custom-task-item ${isDone ? 'checked' : ''}" role="checkbox" aria-checked="${isDone}" tabindex="0" data-task-index="${idx}">
          <div class="check-row-left">
            <div class="custom-check-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </div>
            <div>
              <span class="check-title-main">${esc(task)}</span>
              <span class="check-desc-sub">مهمة مقررة لهذا اليوم وفق جدول توزيع أيام الأسبوع</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.custom-task-item').forEach(item => {
      const toggle = () => {
        triggerHaptic(20);
        const idx = parseInt(item.getAttribute('data-task-index'), 10);
        const taskName = customTasks[idx];
        if (!taskName) return;
        if (!log.customTasks) log.customTasks = {};
        log.customTasks[taskName] = !log.customTasks[taskName];
        if (log.customTasks[taskName]) {
          showToast(`كفو، أنجزت: ${taskName}`);
        }
        persistState();
        renderDailyChecklist();
      };
      item.addEventListener('click', toggle);
      item.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle();
        }
      });
    });
  }


  // --- تقسيم السورة السابقة إلى أرباع تتكرر دورياً لضمان قوة الربط والتثبيت ---
  function getPreviousSurahName() {
    const curName = (AppState.surahConfig && AppState.surahConfig.name) || 'التوبة';
    const isReverse = isReverseMemorization();

    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);

    if (surahs.length > 0) {
      const curSurah = surahs.find(s => s.name === curName);
      if (curSurah) {
        const curId = curSurah.id;
        let targetId;
        if (isReverse) {
          // من الناس إلى الفاتحة (تصاعدي 114 -> 1): السورة السابقة المكتملة لسورة 9 (التوبة) هي 10 (يونس)
          targetId = (curId < 114) ? curId + 1 : 114;
        } else {
          // من الفاتحة إلى الناس (تنازلي 1 -> 114): السورة السابقة المكتملة لسورة 9 (التوبة) هي 8 (الأنفال)
          targetId = (curId > 1) ? curId - 1 : 1;
        }
        const prevSurah = surahs.find(s => s.id === targetId);
        if (prevSurah) {
          if (AppState.surahConfig) {
            AppState.surahConfig.previousSurah = prevSurah.name;
          }
          return prevSurah.name;
        }
      }
    }

    const fallback = isReverse ? 'يونس' : 'الأنفال';
    if (AppState.surahConfig) {
      AppState.surahConfig.previousSurah = fallback;
    }
    return fallback;
  }

  function getSurahQuarters(surahName) {
    const sName = surahName || getPreviousSurahName();
    let surah = null;
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    if (surahs.length > 0) {
      surah = surahs.find(s => s.name === sName);
    }
    if (!surah) {
      surah = { id: 8, name: "الأنفال", verses: 75, type: "مدنية", startPage: 177, endPage: 186 };
    }

    // 1. تقسيم الأرباع المعتمدة بالمصحف الشريف بدءاً من بداية السورة (تسعة أرباع لسورة التوبة)
    const quartersDict = (typeof QURAN_SURAH_QUARTERS !== 'undefined') ? QURAN_SURAH_QUARTERS : (window.QURAN_SURAH_QUARTERS || null);
    if (quartersDict && quartersDict[surah.id]) {
      const rawList = quartersDict[surah.id];
      const quarters = rawList.map((q, idx) => ({
        num: idx + 1,
        name: `الربع ${idx + 1}`,
        from: q[0],
        to: q[1],
        fromPage: q[2],
        toPage: q[3]
      }));
      return { surah, quarters };
    }

    // احتياط في حال عدم توفر خريطة الأرباع
    const v = surah.verses;
    const quarters = [
      { num: 1, name: 'الربع 1', from: 1, to: v, fromPage: surah.startPage, toPage: surah.endPage }
    ];
    return { surah, quarters };
  }

  function getPrevSurahQuarterForDate(dateStr) {
    const log = AppState.dailyLogs && AppState.dailyLogs[dateStr];
    if (log && log.prevSurahQuarter) {
      return log.prevSurahQuarter;
    }

    const prevSurahName = getPreviousSurahName();
    const { quarters } = getSurahQuarters(prevSurahName);
    const totalQuarters = Math.max(1, quarters.length);

    let anchor = AppState.prevSurahAnchor;
    if (!anchor || !anchor.date) {
      const todayStr = getTodayDateString();
      anchor = { date: todayStr, quarter: 1 };
      AppState.prevSurahAnchor = anchor;
    }

    if (dateStr === anchor.date) {
      return ((anchor.quarter - 1) % totalQuarters) + 1;
    }

    const dAnchor = parseDate(anchor.date);
    const dTarget = parseDate(dateStr);
    const isForward = dTarget > dAnchor;

    let activeDaysCount = 0;
    let cur = new Date(dAnchor.getTime());

    if (isForward) {
      while (true) {
        cur.setDate(cur.getDate() + 1);
        const curY = cur.getFullYear();
        const curM = String(cur.getMonth() + 1).padStart(2, '0');
        const curD = String(cur.getDate()).padStart(2, '0');
        const curStr = `${curY}-${curM}-${curD}`;

        const routine = routineFor(curStr);
        if (!routine || routine.hasConsolidation !== false) {
          activeDaysCount++;
        }
        if (curStr === dateStr || cur >= dTarget) break;
      }
      return ((anchor.quarter - 1 + activeDaysCount) % totalQuarters) + 1;
    } else {
      while (true) {
        const curY = cur.getFullYear();
        const curM = String(cur.getMonth() + 1).padStart(2, '0');
        const curD = String(cur.getDate()).padStart(2, '0');
        const curStr = `${curY}-${curM}-${curD}`;

        const routine = routineFor(curStr);
        if (!routine || routine.hasConsolidation !== false) {
          activeDaysCount++;
        }
        if (curStr === dateStr || cur <= dTarget) break;
        cur.setDate(cur.getDate() - 1);
      }
      const raw = (anchor.quarter - 1 - (activeDaysCount % totalQuarters)) % totalQuarters;
      return (raw < 0 ? raw + totalQuarters : raw) + 1;
    }
  }

  function getPrevSurahQuarterContext(log) {
    const isTathbeet = isTathbeetActive();
    const consSurahName = isTathbeet
      ? ((AppState.surahConfig && AppState.surahConfig.name) || 'الأنفال')
      : getPreviousSurahName();
    const { quarters } = getSurahQuarters(consSurahName);

    const qNum = log.prevSurahQuarter || getPrevSurahQuarterForDate(AppState.selectedDate);
    const validQNum = (qNum >= 1 && qNum <= quarters.length) ? qNum : 1;
    log.prevSurahQuarter = validQNum;
    const activeQuarter = quarters.find(q => q.num === validQNum) || quarters[0];
    return { consSurahName, quarters, activeQuarter };
  }

  function buildDynamicTaskCardHtml(task, log, ctx) {
    const target = Math.max(1, Math.min(50, parseInt(task.count, 10) || 1));
    const prog = getDailyTaskProgress(log, task);
    const isDone = prog >= target;
    const key = task.builtinKey || task.id;

    if (key === 'prevSurahQuarters' || task.id === 'cons_prev_quarters') {
      const qCtx = ctx.prevQuarterCtx || getPrevSurahQuarterContext(log);
      const { consSurahName, quarters, activeQuarter } = qCtx;
      const quarterPillHtml = `
        <div class="prev-quarter-pill-wrapper" onclick="event.stopPropagation();">
          <select id="prevSurahQuarterSelect" class="prev-quarter-hidden-select" aria-label="تحديد الربع">
            ${quarters.map(q => `
              <option value="${q.num}" ${q.num === activeQuarter.num ? 'selected' : ''}>
                الربع ${q.num}: الآيات ${q.from} - ${q.to} (ص ${q.fromPage} - ${q.toPage})
              </option>
            `).join('')}
          </select>
          <div class="prev-quarter-pill-box">
            <span id="prevQuarterDisplayNum">${activeQuarter.num}</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="prev-quarter-chevron">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </div>
        </div>
      `;

      if (target === 1) {
        return `
          <div class="check-row-item prev-surah-custom-card dynamic-check-task-card ${isDone ? 'checked' : ''}" role="checkbox" aria-checked="${isDone}" tabindex="0" data-task-id="${esc(task.id)}">
            <div class="check-row-left">
              <div class="custom-check-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
              <div class="prev-surah-details-col">
                <span class="check-title-main">${esc(task.name)}</span>
                <div class="prev-surah-main-text">
                  سرد من سورة <span class="prev-surah-green-txt">${esc(consSurahName)}</span>
                  الربع: <span class="prev-surah-green-txt">${activeQuarter.num} من ${quarters.length} أرباع</span>
                </div>
                <div class="prev-surah-ayahs-text">الآيات من ${activeQuarter.from}-${activeQuarter.to}</div>
              </div>
            </div>
            ${quarterPillHtml}
          </div>
        `;
      }

      return `
        <div class="official-counter-module dynamic-counter-task-card ${isDone ? 'is-completed' : ''}" data-task-id="${esc(task.id)}">
          <div class="counter-info-text" style="flex:1;min-width:0;padding-left:8px;">
            <span class="counter-title-bold">${esc(task.name)} ${esc(formatTimesParen(target))}</span>
            <span class="counter-desc-muted">سورة ${esc(consSurahName)} • الربع ${activeQuarter.num} من ${quarters.length} (الآيات ${activeQuarter.from}-${activeQuarter.to})</span>
          </div>
          <div class="dynamic-task-quarter-right">
            ${quarterPillHtml}
            <div class="counter-action-group">
              <button type="button" class="btn-counter-square dynamic-task-dec" data-task-id="${esc(task.id)}" aria-label="إنقاص ${esc(task.name)}">−</button>
              <div class="counter-display-box ${isDone ? 'completed' : ''}">${prog}</div>
              <button type="button" class="btn-counter-square dynamic-task-inc" data-task-id="${esc(task.id)}" aria-label="زيادة ${esc(task.name)}">+</button>
            </div>
          </div>
        </div>
      `;
    }

    let subtitle = task.desc || '';
    if (key === 'dailyReview' || task.id === 'rev_daily') {
      subtitle = ctx.reviewSubtitle || 'مراجعة الأجزاء اليومية المقررة';
    } else if (!subtitle) {
      subtitle = task.section === 'memo' ? 'مهمة حفظ يومية' : (task.section === 'consolidation' ? 'مهمة تثبيت يومية' : 'مهمة مراجعة يومية');
    }

    if (target === 1) {
      return `
        <div class="check-row-item dynamic-check-task-card ${isDone ? 'checked' : ''}" role="checkbox" aria-checked="${isDone}" tabindex="0" data-task-id="${esc(task.id)}">
          <div class="check-row-left">
            <div class="custom-check-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </div>
            <div>
              <span class="check-title-main">${esc(task.name)}</span>
              <span class="check-desc-sub">${esc(subtitle)}</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="official-counter-module dynamic-counter-task-card ${isDone ? 'is-completed' : ''}" data-task-id="${esc(task.id)}">
        <div class="counter-info-text" style="flex:1;min-width:0;padding-left:8px;">
          <span class="counter-title-bold">${esc(task.name)} ${esc(formatTimesParen(target))}</span>
          <span class="counter-desc-muted">${esc(subtitle)}</span>
        </div>
        <div class="counter-action-group">
          <button type="button" class="btn-counter-square dynamic-task-dec" data-task-id="${esc(task.id)}" aria-label="إنقاص ${esc(task.name)}">−</button>
          <div class="counter-display-box ${isDone ? 'completed' : ''}">${prog}</div>
          <button type="button" class="btn-counter-square dynamic-task-inc" data-task-id="${esc(task.id)}" aria-label="زيادة ${esc(task.name)}">+</button>
        </div>
      </div>
    `;
  }

  function renderDynamicSectionTasks(containerId, tasks, log, ctx = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = tasks.map(t => buildDynamicTaskCardHtml(t, log, ctx)).join('');

    if (ctx.prevQuarterCtx) {
      const selectEl = document.getElementById('prevSurahQuarterSelect');
      if (selectEl) {
        selectEl.onchange = (e) => {
          const targetNum = parseInt(e.target.value, 10);
          triggerHaptic(15);
          log.prevSurahQuarter = targetNum;
          AppState.prevSurahAnchor = { date: AppState.selectedDate, quarter: targetNum };
          showToast(`اخترنا الربع ${targetNum} من سورة ${ctx.prevQuarterCtx.consSurahName}`);
          renderDailyChecklist();
          persistState();
        };
      }
    }
  }

  function renderHomeConsolidationTasks(log) {
    const wrap = document.getElementById('homeConsolidationQuartersWrap');
    if (!wrap) return;

    if (!AppState.isConsolidationMode) {
      wrap.setAttribute('hidden', '');
      wrap.innerHTML = '';
      return;
    }

    wrap.removeAttribute('hidden');
    const tSurahName = getActiveTathbeetSurahName() || (AppState.surahConfig && AppState.surahConfig.name) || 'الفاتحة';
    const tProg = getSurahTathbeetProgress(tSurahName);
    const sId = tProg.surahId;
    const quarters = tProg.quarters || [];

    const bannerHtml = `
      <div class="home-cons-summary-banner">
        <span>تثبيت سورة ${esc(tProg.surahName)}</span>
        <span class="home-cons-summary-meta">${tProg.completedQuarters} من ${tProg.totalQuarters} أرباع (${tProg.percent}%)</span>
      </div>
    `;

    const cardsHtml = quarters.map(q => {
      const prog = getQuarterItemProgress(sId, q.fromAyah, q.toAyah);
      const isDone = !!(prog.heardFirstTime && prog.recordedRecitation && prog.repetitionCount >= 7);
      const repCount = Math.max(0, Math.min(7, parseInt(prog.repetitionCount, 10) || 0));
      const pageSpan = (q.fromPage && q.toPage) ? ` • ص ${q.fromPage}-${q.toPage}` : '';

      return `
        <div class="home-cons-quarter-card${isDone ? ' is-done' : ''}" data-quarter-num="${q.num}" data-from="${q.fromAyah}" data-to="${q.toAyah}">
          <div class="home-cons-quarter-top">
            <div class="home-cons-quarter-info">
              <div class="home-cons-quarter-title">${esc(q.title)}</div>
              <div class="home-cons-quarter-range">الآيات ${q.fromAyah} - ${q.toAyah}${pageSpan}</div>
            </div>
            <button type="button" class="home-cons-quarter-check-btn" data-cons-action="toggle-quarter" aria-label="إتمام ${esc(q.title)}" aria-pressed="${isDone ? 'true' : 'false'}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </button>
          </div>
          <div class="home-cons-quarter-actions">
            <button type="button" class="home-cons-step-btn${prog.heardFirstTime ? ' active' : ''}" data-cons-action="toggle-hear">سماع القارئ</button>
            <button type="button" class="home-cons-step-btn${prog.recordedRecitation ? ' active' : ''}" data-cons-action="toggle-rec">تسجيل وتسميع</button>
            <div class="home-cons-rep-box">
              <button type="button" class="home-cons-rep-btn" data-cons-action="rep-minus" aria-label="إنقاص التكرار">−</button>
              <span class="home-cons-rep-val">${repCount}/7</span>
              <button type="button" class="home-cons-rep-btn" data-cons-action="rep-plus" aria-label="زيادة التكرار">+</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    wrap.innerHTML = bannerHtml + cardsHtml;

    wrap.querySelectorAll('.home-cons-quarter-card').forEach(card => {
      const fromA = parseInt(card.getAttribute('data-from'), 10);
      const toA = parseInt(card.getAttribute('data-to'), 10);

      card.querySelectorAll('[data-cons-action]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          triggerHaptic(18);
          const action = btn.getAttribute('data-cons-action');
          const curProg = Object.assign({ heardFirstTime: false, recordedRecitation: false, repetitionCount: 0 }, getQuarterItemProgress(sId, fromA, toA));

          if (action === 'toggle-quarter') {
            const wasDone = !!(curProg.heardFirstTime && curProg.recordedRecitation && curProg.repetitionCount >= 7);
            curProg.heardFirstTime = !wasDone;
            curProg.recordedRecitation = !wasDone;
            curProg.repetitionCount = wasDone ? 0 : 7;
          } else if (action === 'toggle-hear') {
            curProg.heardFirstTime = !curProg.heardFirstTime;
          } else if (action === 'toggle-rec') {
            curProg.recordedRecitation = !curProg.recordedRecitation;
          } else if (action === 'rep-plus') {
            curProg.repetitionCount = Math.min(7, (parseInt(curProg.repetitionCount, 10) || 0) + 1);
          } else if (action === 'rep-minus') {
            curProg.repetitionCount = Math.max(0, (parseInt(curProg.repetitionCount, 10) || 0) - 1);
          }

          saveQuarterItemProgress(sId, fromA, toA, curProg);
          const activeLog = log || getCurrentDailyLog();
          const updatedProg = getSurahTathbeetProgress(tSurahName);

          if (activeLog) {
            activeLog.isConsolidationSession = true;
            activeLog.consolidationSurahName = updatedProg.surahName;
            activeLog.consolidationSnapshot = {
              completed: updatedProg.completedQuarters,
              total: updatedProg.totalQuarters,
              percent: Math.min(100, Math.round(updatedProg.percent))
            };
          }

          if (updatedProg.isFinished) {
            completeSurahConsolidationAndAdvance(sId);
            return;
          }

          if (AppState.surahConfig && AppState.surahConfig.consolidationCompletedDate) {
            AppState.surahConfig.consolidationCompletedDate = null;
            AppState.surahConfig.consolidationCompletedSurah = null;
            if (AppState.surahConfig.status === 'consolidation_completed') {
              AppState.surahConfig.status = 'ready_for_consolidation';
            }
          }
          if (AppState.tathbeetState && AppState.tathbeetState.consolidationCompletedDate) {
            AppState.tathbeetState.consolidationCompletedDate = '';
            AppState.tathbeetState.consolidationCompletedSurah = '';
          }
          try {
            localStorage.removeItem('seraj_consolidation_completed_date');
            localStorage.removeItem('seraj_consolidation_completed_surah');
          } catch (_) { }

          persistState();
          renderSurahCard();
          renderHomeConsolidationTasks(activeLog);
          renderMilestoneSummary(activeLog);
          renderDateScroller();
          if (typeof window.renderQuarterConsolidationUI === 'function') {
            window.renderQuarterConsolidationUI();
          }
        });
      });
    });
  }
  window.renderHomeConsolidationTasks = renderHomeConsolidationTasks;

  function renderDailyChecklist() {
    const log = getCurrentDailyLog();
    const isConsOnly = !!AppState.isConsolidationMode;

    // عزل تام لوضع تثبيت السورة بالأرباع: إظهار أرباع التثبيت فقط وإخفاء وتفريغ المهام العادية
    const memoListEl = document.getElementById('dailyMemoTasksList');
    const consListEl = document.getElementById('dailyConsolidationTasksList');
    const reviewListEl = document.getElementById('dailyReviewTasksList');
    const manualConsEl = document.getElementById('manualConsolidationContainer');
    const customListEl = document.getElementById('customTasksList');

    renderHomeConsolidationTasks(log);

    if (isConsOnly) {
      [memoListEl, consListEl, reviewListEl, manualConsEl, customListEl].forEach(el => {
        if (!el) return;
        el.hidden = true;
        el.setAttribute('hidden', '');
        el.style.display = 'none';
        el.innerHTML = '';
      });
      renderDynamicVisibility();
      renderMissed(log);
      renderMilestoneSummary(log);
      renderDateScroller();
      return;
    }

    [memoListEl, consListEl, reviewListEl, customListEl].forEach(el => {
      if (!el) return;
      el.hidden = false;
      el.removeAttribute('hidden');
      el.style.display = '';
    });

    // 1. مهام الحفظ الجديد الديناميكية
    renderDynamicSectionTasks('dailyMemoTasksList', getCustomDailyTasks('memo'), log);

    // 2. مهام التثبيت اليومية العادية
    const prevQuarterCtx = getPrevSurahQuarterContext(log);
    renderDynamicSectionTasks('dailyConsolidationTasksList', getCustomDailyTasks('consolidation'), log, { prevQuarterCtx });

    // 3. مهام المراجعة الدورية الديناميكية + شارة اليوم النشط
    const totalDays = getCycleDaysCount();
    const isCompletedAdvanced = !!(log && log.reviewStepAdvanced);
    const activeCycleNum = (isCompletedAdvanced && log.cycleDay)
      ? Math.min(totalDays, Math.max(1, parseInt(log.cycleDay, 10) || 1))
      : getCycleDayForDate(AppState.selectedDate);
    if (!isCompletedAdvanced) {
      AppState.activeCycleDay = activeCycleNum;
    }
    if (log) log.cycleDay = activeCycleNum;
    const currentCycleEntry = AppState.tenDaySchedule.find(item => item.day == activeCycleNum) || AppState.tenDaySchedule[0] || { day: 1, nearReview: "غير محدد", distantReview: "غير محدد" };

    const cycleDayBadge = document.getElementById('periodicCycleDayBadge');
    if (cycleDayBadge) {
      cycleDayBadge.textContent = `اليوم ${activeCycleNum} من ${totalDays}`;
    }

    const isSingleMode = AppState.reviewSystemMode === 'single';
    const reviewSubtitle = isSingleMode
      ? `المقررة: ${currentCycleEntry.singleReview || currentCycleEntry.nearReview || "غير محدد"}`
      : `القريبة: ${currentCycleEntry.nearReview || "غير محدد"} • البعيدة: ${currentCycleEntry.distantReview || "غير محدد"}`;

    renderDynamicSectionTasks('dailyReviewTasksList', getCustomDailyTasks('review'), log, { reviewSubtitle });

    // بطاقتا سرد حصيلة الأسبوع (يوم السرد والاختبار)
    const memoExamCard = document.getElementById('weeklyMemoExamCard');
    if (memoExamCard) {
      const isDone = !!log.weeklyMemoExamCheck;
      if (isDone) {
        memoExamCard.classList.add('checked', 'completed');
        memoExamCard.setAttribute('aria-checked', 'true');
      } else {
        memoExamCard.classList.remove('checked', 'completed');
        memoExamCard.setAttribute('aria-checked', 'false');
      }
    }

    const reviewExamCard = document.getElementById('weeklyReviewExamCard');
    if (reviewExamCard) {
      const isDone = !!log.weeklyReviewExamCheck;
      if (isDone) {
        reviewExamCard.classList.add('checked', 'completed');
        reviewExamCard.setAttribute('aria-checked', 'true');
      } else {
        reviewExamCard.classList.remove('checked', 'completed');
        reviewExamCard.setAttribute('aria-checked', 'false');
      }
    }

    // بطاقة الاختبار الأسبوعي المخصصة (يوم الاختبار)
    const weeklyTestCard = document.getElementById('weeklyTestDoneCard');
    if (weeklyTestCard) {
      const isTestDone = !!(log.weeklyTestCheck || log.weeklyExamCheck);
      weeklyTestCard.classList.toggle('checked', isTestDone);
      weeklyTestCard.classList.toggle('completed', isTestDone);
      weeklyTestCard.setAttribute('aria-checked', String(isTestDone));
    }

    // بطاقة إتمام اختبار وحصيلة الأسبوع (للتوافق)
    const examCard = document.getElementById('weeklyExamCheckboxCard');
    if (examCard) {
      const isDone = !!(log.weeklyExamCheck || (log.weeklyMemoExamCheck && log.weeklyReviewExamCheck));
      if (isDone) {
        examCard.classList.add('checked', 'completed');
        examCard.setAttribute('aria-checked', 'true');
      } else {
        examCard.classList.remove('checked', 'completed');
        examCard.setAttribute('aria-checked', 'false');
      }
      const statusText = document.getElementById('weeklyExamCheckStatus');
      if (statusText) {
        statusText.textContent = isDone ? 'تمت، أنجزت اختبار وسرد الأسبوع' : 'اضغط لتأكيد الإنجاز أو ابدأ التسميع التفاعلي';
      }
    }

    renderDynamicVisibility();
    renderCustomTasks(log);
    renderMissed(log);
    renderMilestoneSummary(log);
    renderDateScroller(); // تحديث دوائر التقدم اليومية مباشرة عند تغيير أي مهمة
    renderManualConsolidations();
  }

  // 5. Render Milestone Summary
  function renderMilestoneSummary(log) {
    const stats = calculateDailyProgress(log, AppState.selectedDate);
    const circle = document.getElementById('milestoneCircleBar');
    const text = document.getElementById('milestonePercentText');
    const tasksCount = document.getElementById('milestoneTasksCount');

    if (text) text.textContent = `${stats.percent}%`;
    if (tasksCount) tasksCount.textContent = `${stats.completed} من ${stats.total} مهمة مكتملة`;

    if (circle) {
      const offset = 157 - (stats.percent / 100) * 157;
      circle.style.strokeDashoffset = offset;
    }

    if (stats.total > 0 && stats.percent === 100) {
      if (!log._notifiedCompletion) {
        log._notifiedCompletion = true;
        showToast('عاش، قفّلت ورد اليوم كامل');
      }
    } else {
      log._notifiedCompletion = false;
    }
  }

  // 6. Render Date Scroller (Modern Circular Days with Progress Ring & Arabic Greeting)
  function renderDateScroller() {
    const scroller = document.getElementById('weekScroller');
    if (!scroller) return;

    try {
      scroller.innerHTML = '';
      const today = new Date();

      // SVG Flame Icon for Completed / Streak days
      const flameSvg = `<svg class="streak-flame-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5C11.5 4 10 6 8.5 7.5C6.5 9.5 5 12 5 14.5C5 18.5 8.1 21.5 12 21.5C15.9 21.5 19 18.5 19 14.5C19 11 16.5 7 14 4.5C13.5 4 13 3 12.5 2.5C12.3 2.3 12.1 2.3 12 2.5ZM12 8C13.2 9.4 14.5 11.5 14.5 13.8C14.5 15.3 13.4 16.5 12 16.5C10.6 16.5 9.5 15.3 9.5 13.8C9.5 12 10.7 9.8 12 8Z"/></svg>`;

      // حساب بداية الأسبوع من يوم السبت (بدلاً من الأحد) مع تثبيت التوقيت المحلي عند الظهر لمنع انزياح المناطق الزمنية
      const activeDateStr = AppState.selectedDate || getTodayDateString();
      const baseDate = parseDate(activeDateStr);
      const dayOfWeek = baseDate.getDay(); // 0 = الأحد, 6 = السبت
      const diffFromSaturday = (dayOfWeek + 1) % 7; // الفارق عن يوم السبت

      for (let i = 0; i < 7; i++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - diffFromSaturday + i, 12, 0, 0);

        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dateNum = String(d.getDate()).padStart(2, '0');
        const dateString = `${y}-${m}-${dateNum}`;
        const dayName = ARABIC_DAYS[d.getDay()];

        const isSelected = dateString === AppState.selectedDate;
        const log = (AppState.dailyLogs && AppState.dailyLogs[dateString]) ? AppState.dailyLogs[dateString] : null;
        const routine = getRoutineForDate(dateString);
        const isRest = getRoutineDayMode(routine) === 'rest';

        let percent = 0;
        let isCompleted = false;
        if (isRest) {
          percent = 100;
          isCompleted = true;
        } else if (log) {
          const stats = calculateDailyProgress(log, dateString);
          percent = stats.percent || 0;
          isCompleted = isDayCompleted(dateString);
        }

        // حساب قوس التقدم الدائري بنصف قطر 17 (المحيط = 106.8)
        const C = 106.8;
        const dashOffset = (C - (percent / 100) * C).toFixed(1);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `week-day-col ${isSelected ? 'selected-day' : ''} ${isCompleted ? 'has-streak is-completed' : ''} ${percent > 0 ? 'has-progress' : ''}`;
        btn.setAttribute('aria-label', `${dayName} ${dateNum} - إنجاز ${percent}%`);
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

        btn.innerHTML = `
          <span class="week-day-name">${dayName}</span>
          <div class="week-day-circle-wrap">
            <svg class="day-progress-svg" viewBox="0 0 42 42" aria-hidden="true">
              <circle class="day-progress-track" cx="21" cy="21" r="17" />
              <circle class="day-progress-fill" cx="21" cy="21" r="17"
                      stroke-dasharray="106.8"
                      stroke-dashoffset="${dashOffset}" />
            </svg>
            <div class="day-progress-inner">
              ${isCompleted ? flameSvg : `<span class="week-day-num">${dateNum}</span>`}
            </div>
          </div>
        `;

        btn.addEventListener('click', () => {
          if (typeof window.selectCalendarDay === 'function') {
            window.selectCalendarDay(dateString);
          } else {
            triggerHaptic(15);
            AppState.selectedDate = dateString;
            checkAutoDayTransitions(dateString);
            renderAll();
          }
        });

        scroller.appendChild(btn);
      }
    } catch (err) {
      console.error('Error rendering week circular scroller:', err);
    }

    // Update Greeting & Dates
    try {
      const hijriBadge = document.getElementById('hijriDateText');
      const gregBadge = document.getElementById('gregorianDateText');
      const greetingNameEl = document.getElementById('homeGreetingName');
      const userInitialEl = document.getElementById('homeUserInitial');
      const userAvatarEl = document.getElementById('homeUserAvatar');

      // User name from storage
      const rawStoredName = localStorage.getItem('tibyan_user_name') || '';
      const displayName = rawStoredName.replace(/^يا\s+/, '').trim() || 'حافظ القرآن';
      if (greetingNameEl) {
        greetingNameEl.textContent = `حيّاك الله يا ${displayName}، هذا وردك اليوم`;
      }
      if (userInitialEl) {
        let initialChar = 'ح';
        const cleanInitial = rawStoredName.replace(/^يا\s+/, '').trim();
        if (cleanInitial) initialChar = cleanInitial.charAt(0);
        userInitialEl.textContent = initialChar;
      }

      if (userAvatarEl && !userAvatarEl._hasClickListener) {
        userAvatarEl._hasClickListener = true;
        userAvatarEl.style.cursor = 'pointer';
        userAvatarEl.title = 'تعديل اسمك';
        userAvatarEl.addEventListener('click', () => {
          const cur = localStorage.getItem('tibyan_user_name') || '';
          const input = prompt('اكتب اسمك عشان نرحب فيك باليومية:', cur);
          if (input !== null) {
            const trimmed = input.trim();
            if (trimmed) {
              localStorage.setItem('tibyan_user_name', trimmed);
            } else {
              localStorage.removeItem('tibyan_user_name');
            }
            const sInput = document.getElementById('settingsUserNameInput');
            if (sInput) sInput.value = trimmed;
            renderDateScroller();
          }
        });
      }

      const accGreetingText = document.getElementById('accountGreetingNameText');
      if (accGreetingText) {
        accGreetingText.textContent = displayName;
      }

      const accGreetingBtn = document.getElementById('accountGreetingName');
      if (accGreetingBtn && !accGreetingBtn._hasClickListener) {
        accGreetingBtn._hasClickListener = true;
        accGreetingBtn.style.cursor = 'pointer';
        accGreetingBtn.addEventListener('click', () => {
          const cur = localStorage.getItem('tibyan_user_name') || '';
          const input = prompt('اكتب اسمك عشان نرحب فيك باليومية:', cur);
          if (input !== null) {
            const trimmed = input.trim();
            if (trimmed) {
              localStorage.setItem('tibyan_user_name', trimmed);
            } else {
              localStorage.removeItem('tibyan_user_name');
            }
            renderDateScroller();
            const curUser = window.quranStorage && window.quranStorage.auth ? window.quranStorage.auth.currentUser : null;
            renderAccount(curUser);
            showToast('تم، حدّثنا اسمك');
          }
        });
      }

      const activeDateStr = AppState.selectedDate || getTodayDateString();
      const currentSelectedDate = new Date(activeDateStr + 'T12:00:00');
      const selectedDayName = ARABIC_DAYS[currentSelectedDate.getDay()];
      const hijriFormatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      let formattedHijri = hijriFormatter.format(currentSelectedDate);
      // إزالة أي هـ مكررة إن كانت موجودة مسبقاً في ناتج التنسيق لضمان ظهور "هـ" واحدة فقط
      formattedHijri = formattedHijri.replace(/\s*هـ?\s*$/g, '').trim();
      if (hijriBadge) {
        hijriBadge.textContent = `${selectedDayName} · ${formattedHijri} هـ`;
      }
      if (gregBadge) {
        gregBadge.textContent = currentSelectedDate.toLocaleDateString('ar-EG', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
      }
    } catch (e) {
      console.warn('Error formatting hijri date:', e);
      const hijriBadge = document.getElementById('hijriDateText');
      if (hijriBadge) hijriBadge.textContent = AppState.selectedDate;
    }
  }

  // 7. Render Review Schedule Table View
  function renderTenDayScheduleTable() {
    const container = document.getElementById('tenDayScheduleList');
    if (!container) return;

    const totalDays = getCycleDaysCount();
    const isSingleMode = AppState.reviewSystemMode === 'single';

    const inputEl = document.getElementById('reviewDaysCountInput');
    if (inputEl && document.activeElement !== inputEl) {
      inputEl.value = totalDays;
    }
    const titleEl = document.getElementById('scheduleCycleTitle');
    if (titleEl) titleEl.textContent = `دورة المراجعة خلال ${totalDays} أيام`;

    container.innerHTML = '';

    AppState.tenDaySchedule.forEach(item => {
      const isCurrentActive = item.day === AppState.activeCycleDay;
      const card = document.createElement('div');
      card.className = `schedule-day-box-formal ${isCurrentActive ? 'active-cycle-day' : ''}`;

      if (isSingleMode) {
        card.innerHTML = `
          <div class="schedule-day-top-bar">
            <div class="schedule-day-label">
              <span>اليوم ${item.day}</span>
              ${isCurrentActive ? '<span class="formal-tag" style="color:var(--primary-medium);font-weight:300;">اليوم النشط حالياً</span>' : ''}
            </div>
            <button class="set-active-day-btn ${isCurrentActive ? 'is-active' : 'not-active'}" data-day="${item.day}" type="button" title="${isCurrentActive ? 'اليوم النشط حالياً' : 'اضغط للتعيين كيوم نشط'}">
              ${isCurrentActive ? '<span class="dot-active">●</span> نشط' : 'تفعيل'}
            </button>
          </div>
          
        <div class="inputs-grid-portions">
          <div class="portion-field-col" style="grid-column: 1 / -1; width: 100%;">
            <label>المراجعة المقررة:</label>
            <input type="text" class="single-input" data-day="${item.day}" value="${item.singleReview || item.nearReview || ''}" placeholder="السور أو الأجزاء المقررة..." />
          </div>
        </div>

        `;
      } else {
        card.innerHTML = `
          <div class="schedule-day-top-bar">
            <div class="schedule-day-label">
              <span>اليوم ${item.day}</span>
              ${isCurrentActive ? '<span class="formal-tag" style="color:var(--primary-medium);font-weight:300;">اليوم النشط حالياً</span>' : ''}
            </div>
            <button class="set-active-day-btn ${isCurrentActive ? 'is-active' : 'not-active'}" data-day="${item.day}" type="button" title="${isCurrentActive ? 'اليوم النشط حالياً' : 'اضغط للتعيين كيوم نشط'}">
              ${isCurrentActive ? '<span class="dot-active">●</span> نشط' : 'تفعيل'}
            </button>
          </div>
          <div class="inputs-grid-portions">
            <div class="portion-field-col">
              <label>المراجعة القريبة:</label>
              <input type="text" class="near-input" data-day="${item.day}" value="${item.nearReview || ''}" placeholder="السور أو الأوجه..." />
            </div>
            <div class="portion-field-col">
              <label>المراجعة البعيدة:</label>
              <input type="text" class="distant-input" data-day="${item.day}" value="${item.distantReview || ''}" placeholder="السور أو الأجزاء..." />
            </div>
          </div>
        `;
      }

      card.querySelector('.set-active-day-btn').addEventListener('click', () => {
        triggerHaptic(20);
        AppState.activeCycleDay = item.day;
        const currentLog = getCurrentDailyLog();
        currentLog.cycleDay = item.day;
        currentLog.reviewStepAdvanced = false;
        AppState.cycleAnchor = { date: AppState.selectedDate, cycleDay: item.day };
        persistState();
        renderAll();
        renderTenDayScheduleTable();
        showToast(`تم، حدّدنا اليوم ${item.day} كيومك النشط`);
      });

      const singleInput = card.querySelector('.single-input');
      if (singleInput) {
        singleInput.addEventListener('change', (e) => {
          const val = e.target.value.trim();
          item.singleReview = val;
          item.nearReview = val;
          persistState();
          renderDailyChecklist();
        });
      }


      const nearInput = card.querySelector('.near-input');
      if (nearInput) {
        nearInput.addEventListener('change', (e) => {
          item.nearReview = e.target.value.trim();
          persistState();
          renderDailyChecklist();
        });

        const continuousInput = card.querySelector('.continuous-input');
        if (continuousInput) {
          continuousInput.addEventListener('change', (e) => {
            item.continuousReview = e.target.value.trim();
            item.nearReview = e.target.value.trim(); // sync fallback
            persistState();
            renderDailyChecklist();
          });
        }

      }

      const distantInput = card.querySelector('.distant-input');
      if (distantInput) {
        distantInput.addEventListener('change', (e) => {
          item.distantReview = e.target.value.trim();
          persistState();
          renderDailyChecklist();
        });
      }

      container.appendChild(card);
    });
  }

  // 8. Render Weekly Schedule View
  function renderWeeklyScheduleView() {
    const container = document.getElementById('weeklyScheduleList');
    if (!container) return;

    container.innerHTML = '';

    DAY_KEYS.forEach((key) => {
      const routine = AppState.weeklySchedule[key] || DEFAULT_WEEKLY_SCHEDULE[key];
      const card = document.createElement('div');
      card.className = 'weekly-card-formal';
      const rawVal = routine.customTask !== undefined ? routine.customTask : (routine.note || '');
      const displayVal = LEGACY_DEFAULT_NOTES.includes(rawVal.trim()) ? '' : rawVal;

      card.innerHTML = `
        <div class="weekly-card-top">
          <h4 class="weekly-day-title">${routine.name}</h4>
          <span style="font-size:0.72rem;color:var(--text-muted)">تخصيص المهام</span>
        </div>
        <div class="weekly-options-grid">
          <div class="weekly-chip-btn ${routine.hasNew ? 'active' : ''}" data-day="${key}" data-prop="hasNew">
            <span>${routine.hasNew ? '' : '○'}</span> حفظ جديد
          </div>
          <div class="weekly-chip-btn ${routine.hasConsolidation ? 'active' : ''}" data-day="${key}" data-prop="hasConsolidation">
            <span>${routine.hasConsolidation ? '' : '○'}</span> تثبيت
          </div>
          <div class="weekly-chip-btn ${routine.hasNearReview ? 'active' : ''}" data-day="${key}" data-prop="hasNearReview">
            <span>${routine.hasNearReview ? '' : '○'}</span> مراجعة قريبة
          </div>
          <div class="weekly-chip-btn ${routine.hasDistantReview ? 'active' : ''}" data-day="${key}" data-prop="hasDistantReview">
            <span>${routine.hasDistantReview ? '' : '○'}</span> مراجعة بعيدة
          </div>
        </div>
        <div class="form-field-group" style="margin-bottom:0">
          <label style="font-size:0.75rem;color:var(--text-main);font-weight:300;display:flex;align-items:center;gap:5px;margin-bottom:4px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px;color:var(--primary);"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            <span>المهمة المخصصة لهذا اليوم:</span>
          </label>
          <input type="text" class="field-input weekly-note-input" data-day="${key}" value="${esc(displayVal)}" placeholder="اكتب مهمتك المخصصة (مثال: سرد المحفوظ كامل)" />
        </div>
      `;

      card.querySelectorAll('.weekly-chip-btn').forEach(chip => {
        chip.addEventListener('click', () => {
          triggerHaptic(15);
          const prop = chip.getAttribute('data-prop');
          routine[prop] = !routine[prop];
          persistState();
          renderWeeklyScheduleView();
          renderDailyChecklist();
        });
      });

      const noteInput = card.querySelector('.weekly-note-input');
      const handleInput = (e) => {
        const val = e.target.value;
        routine.customTask = val;
        routine.note = val;
        persistState();
        renderDailyChecklist();
      };
      noteInput.addEventListener('input', handleInput);
      noteInput.addEventListener('change', handleInput);

      container.appendChild(card);
    });
  }

  function saveCycleSchedule() {
    triggerHaptic(25);
    const dayBoxes = document.querySelectorAll('#tenDayScheduleList .schedule-day-box-formal');
    dayBoxes.forEach((card, index) => {
      if (AppState.tenDaySchedule[index]) {
        const singleInput = card.querySelector('.single-input');
        const nearInput = card.querySelector('.near-input');
        const distantInput = card.querySelector('.distant-input');
        const continuousInput = card.querySelector('.continuous-input');
        if (singleInput) {
          const val = singleInput.value.trim();
          AppState.tenDaySchedule[index].singleReview = val;
          AppState.tenDaySchedule[index].nearReview = val;
        }
        if (nearInput) AppState.tenDaySchedule[index].nearReview = nearInput.value.trim();
        if (distantInput) AppState.tenDaySchedule[index].distantReview = distantInput.value.trim();
        if (continuousInput) {
          AppState.tenDaySchedule[index].continuousReview = continuousInput.value.trim();
          AppState.tenDaySchedule[index].nearReview = continuousInput.value.trim(); // Sync
        }
      }
    });

    const daysInput = document.getElementById('reviewDaysCountInput');
    if (daysInput) {
      const val = parseInt(daysInput.value);
      if (val && val > 0 && val !== getCycleDaysCount()) {
        updateCycleDaysCount(val, false);
      }
    }

    persistState();
    renderDailyChecklist();
    renderDateScroller();
    showToast('تم، حفظنا جدول دورة المراجعة');
  }

  function saveWeeklySchedule() {
    triggerHaptic(25);
    const noteInputs = document.querySelectorAll('#weeklyScheduleList .weekly-note-input');
    noteInputs.forEach(input => {
      const key = input.getAttribute('data-day');
      if (key && AppState.weeklySchedule[key]) {
        const val = input.value.trim();
        AppState.weeklySchedule[key].note = val;
        AppState.weeklySchedule[key].customTask = val;
      }
    });

    persistState();
    renderDailyChecklist();
    showToast('تم، حفظنا جدول الأسبوع');
  }

  // 9. Render Surah Selection in Settings
  function populateSurahSelectDropdown() {
    const select = document.getElementById('settingsSurahSelect');
    if (!select || select.children.length > 1) return;

    if (window.QURAN_SURAHS) {
      window.QURAN_SURAHS.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.textContent = `${s.id}. سورة ${s.name} (${s.verses} آية - ${s.type})`;
        opt.dataset.verses = s.verses;
        select.appendChild(opt);
      });
    }

    select.value = AppState.surahConfig.name;

    const prevSelect = document.getElementById('settingsPrevSurahSelect');
    if (prevSelect && prevSelect.children.length <= 1) {
      const sList = (typeof window !== 'undefined' && window.QURAN_SURAHS) || (typeof QURAN_SURAHS !== 'undefined' ? QURAN_SURAHS : []);
      sList.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.textContent = `${s.id}. سورة ${s.name} (${s.verses} آية - ${s.type})`;
        prevSelect.appendChild(opt);
      });
    }
    if (prevSelect) {
      prevSelect.value = getPreviousSurahName();
    }

    const reverseOrderCheckbox = document.getElementById('settingsReverseMemorizationOrder');
    if (reverseOrderCheckbox) {
      reverseOrderCheckbox.addEventListener('change', () => {
        const reverseBadge = document.getElementById('reverseOrderDirectionBadge');
        if (reverseBadge) {
          reverseBadge.textContent = reverseOrderCheckbox.checked ? '(من الناس للبقرة)' : '(من البقرة للناس)';
          reverseBadge.style.color = reverseOrderCheckbox.checked ? '#d97706' : '#0f3d2e';
          reverseBadge.style.background = reverseOrderCheckbox.checked ? 'rgba(217,119,6,0.1)' : 'rgba(15,61,46,0.1)';
        }
        AppState.reverseMemorizationOrder = reverseOrderCheckbox.checked;
        persistState();
        renderSurahCard();
        // Update previous surah dropdown recommendation
        if (prevSelect && !AppState.surahConfig.previousSurah) {
          prevSelect.value = getPreviousSurahName();
        }
      });
    }

    select.addEventListener('change', (e) => {
      const selectedOpt = select.options[select.selectedIndex];
      const verses = selectedOpt.dataset.verses;
      const surahNameInput = document.getElementById('settingsSurahName');
      const totalVersesInput = document.getElementById('settingsTotalVerses');

      if (surahNameInput) surahNameInput.value = e.target.value;
      if (totalVersesInput && verses) totalVersesInput.value = verses;
    });
  }

  function populateSettingsForm() {
    const surahNameInput = document.getElementById('settingsSurahName');
    const totalVersesInput = document.getElementById('settingsTotalVerses');
    const currentVerseInput = document.getElementById('settingsCurrentVerse');
    const dailyTargetInput = document.getElementById('settingsDailyTarget');
    const activeCycleInput = document.getElementById('settingsActiveCycleDay');
    const reverseOrderCheckbox = document.getElementById('settingsReverseMemorizationOrder');
    const reverseBadge = document.getElementById('reverseOrderDirectionBadge');

    if (reverseOrderCheckbox) {
      reverseOrderCheckbox.checked = !!AppState.reverseMemorizationOrder;
      if (reverseBadge) {
        reverseBadge.textContent = reverseOrderCheckbox.checked ? '(من الناس للبقرة)' : '(من البقرة للناس)';
        reverseBadge.style.color = reverseOrderCheckbox.checked ? '#d97706' : '#0f3d2e';
        reverseBadge.style.background = reverseOrderCheckbox.checked ? 'rgba(217,119,6,0.1)' : 'rgba(15,61,46,0.1)';
      }
    }

    if (surahNameInput) surahNameInput.value = AppState.surahConfig.name;
    if (totalVersesInput) totalVersesInput.value = AppState.surahConfig.totalVerses;
    if (currentVerseInput) currentVerseInput.value = AppState.surahConfig.currentVerse;
    if (dailyTargetInput) dailyTargetInput.value = AppState.surahConfig.dailyTarget;
    if (activeCycleInput) activeCycleInput.value = AppState.activeCycleDay;
    const surahSel = document.getElementById('settingsSurahSelect');
    if (surahSel) surahSel.value = AppState.surahConfig.name;
    const prevSurahSel = document.getElementById('settingsPrevSurahSelect');
    if (prevSurahSel) prevSurahSel.value = getPreviousSurahName();

    const nameInput = document.getElementById('settingsUserNameInput');
    if (nameInput) {
      nameInput.value = localStorage.getItem('tibyan_user_name') || '';
    }
    if (typeof window.renderTasksCustomizerSubpage === 'function') {
      window.renderTasksCustomizerSubpage();
    }
  }

  function populatePlanSettingsForm() {
    const plan = AppState.planConfig || defaultPlanConfig();
    const setCheck = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };

    setCheck('planMemoRepEnabled', plan.memoRep && plan.memoRep.enabled);
    setVal('planMemoRepTarget', (plan.memoRep && plan.memoRep.target) || 10);

    setCheck('planListeningEnabled', plan.listening && plan.listening.enabled);
    setVal('planListeningTarget', (plan.listening && plan.listening.target) || 3);

    setCheck('planRecordingEnabled', plan.recording && plan.recording.enabled);
    setVal('planRecordingTarget', (plan.recording && plan.recording.target) || 3);

    setCheck('planFriendEnabled', plan.friend && plan.friend.enabled);
    setVal('planFriendTarget', (plan.friend && plan.friend.target) || 2);

    setCheck('planNearReviewEnabled', !plan.nearReview || plan.nearReview.enabled);
    setCheck('planDistantReviewEnabled', !plan.distantReview || plan.distantReview.enabled);

    setCheck('planConsolidationEnabled', plan.consolidation && plan.consolidation.enabled);
    setVal('planConsolidationTarget', (plan.consolidation && plan.consolidation.target) || 5);
  }
  window.populateSettingsForm = populateSettingsForm;
  window.populatePlanSettingsForm = populatePlanSettingsForm;
  window.showToast = showToast;

  function showToolsSubpage(subpageId) {
    const toolsView = document.getElementById('view-tools');
    if (toolsView) {
      toolsView.removeAttribute('hidden');
      toolsView.classList.remove('hidden', 'd-none');
      toolsView.classList.add('active');
      toolsView.style.display = 'block';
    }
    const toolsMain = document.getElementById('toolsMainPanel');
    if (toolsMain) {
      toolsMain.style.display = 'none';
      toolsMain.setAttribute('hidden', '');
    }
    const subpages = document.querySelectorAll('#view-tools .tools-subpage');
    subpages.forEach(sp => {
      sp.style.display = 'none';
      sp.setAttribute('hidden', '');
      sp.classList.remove('active');
    });
    const target = document.getElementById(subpageId);
    if (target) {
      target.removeAttribute('hidden');
      target.classList.remove('hidden', 'd-none');
      target.classList.add('active');
      target.style.display = 'flex';
      target.style.visibility = 'visible';
      target.style.opacity = '1';
    }
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { }
  }

  function hideToolsSubpages() {
    const toolsView = document.getElementById('view-tools');
    if (toolsView && toolsView.classList.contains('active')) {
      toolsView.removeAttribute('hidden');
      toolsView.classList.remove('hidden', 'd-none');
      toolsView.style.display = 'block';
    }
    const subpages = document.querySelectorAll('#view-tools .tools-subpage');
    subpages.forEach(sp => {
      sp.style.display = 'none';
      sp.setAttribute('hidden', '');
      sp.classList.remove('active');
    });
    const toolsMain = document.getElementById('toolsMainPanel');
    if (toolsMain) {
      toolsMain.removeAttribute('hidden');
      toolsMain.classList.remove('hidden', 'd-none');
      toolsMain.style.display = 'flex';
      toolsMain.style.visibility = 'visible';
      toolsMain.style.opacity = '1';
    }
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { }
  }

  function ensureToolsViewVisible() {
    const toolsView = document.getElementById('view-tools');
    if (toolsView) {
      toolsView.removeAttribute('hidden');
      toolsView.classList.remove('hidden', 'd-none');
      toolsView.style.display = 'block';
    }
    const subpages = document.querySelectorAll('#view-tools .tools-subpage');
    let hasVisibleSubpage = false;
    subpages.forEach(sp => {
      if (!sp.hasAttribute('hidden') && (sp.classList.contains('active') || (sp.style.display !== 'none' && sp.style.display !== ''))) {
        hasVisibleSubpage = true;
      }
    });

    const toolsMain = document.getElementById('toolsMainPanel');
    if (!hasVisibleSubpage) {
      hideToolsSubpages();
    } else {
      if (toolsMain) {
        toolsMain.style.display = 'none';
        toolsMain.setAttribute('hidden', '');
      }
    }
  }

  window.showToolsSubpage = showToolsSubpage;
  window.hideToolsSubpages = hideToolsSubpages;
  window.ensureToolsViewVisible = ensureToolsViewVisible;

  function showSettingsSubpage(subpageId) {
    if (subpageId === 'settingsExamSubpage') {
      const toolsBtn = document.querySelector('.nav-item-btn[data-tab="view-tools"]');
      if (toolsBtn) toolsBtn.click();
      if (typeof showToolsSubpage === 'function') {
        showToolsSubpage('settingsExamSubpage');
      }
      return;
    }
    const mainPanel = document.getElementById('settingsMainPanel');
    const allSubpages = document.querySelectorAll('#view-settings .settings-subpage');
    if (mainPanel) {
      mainPanel.hidden = true;
      mainPanel.style.display = 'none';
    }
    allSubpages.forEach(p => {
      p.hidden = true;
      p.style.display = 'none';
    });
    const target = document.getElementById(subpageId);
    if (target) {
      target.hidden = false;
      target.style.display = 'block';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function hideSettingsSubpages() {
    const mainPanel = document.getElementById('settingsMainPanel');
    const allSubpages = document.querySelectorAll('#view-settings .settings-subpage');
    allSubpages.forEach(p => {
      p.hidden = true;
      p.style.display = 'none';
    });
    if (mainPanel) {
      mainPanel.hidden = false;
      mainPanel.style.display = 'flex';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.showSettingsSubpage = showSettingsSubpage;
  window.hideSettingsSubpages = hideSettingsSubpages;

  function selectCalendarDay(dateString) {
    triggerHaptic(15);
    AppState.selectedDate = dateString;
    if (typeof checkAutoDayTransitions === 'function') {
      checkAutoDayTransitions(dateString);
    }
    renderAll();
  }
  window.selectCalendarDay = selectCalendarDay;

  function renderAll() {
    if (typeof checkAutoDayTransitions === 'function') {
      checkAutoDayTransitions(AppState.selectedDate);
    }
    renderSurahCard();
    renderDailyChecklist();
    renderDynamicVisibility();
    renderAudioSlots();
    renderDateScroller();
    renderTenDayScheduleTable();
    renderWeeklyScheduleView();
    renderReports();
  }
  window.renderReports = renderReports;
  window.renderAll = renderAll;
  window.renderSurahCard = renderSurahCard;
  window.renderDynamicVisibility = renderDynamicVisibility;
  window.renderDailyChecklist = renderDailyChecklist;

  // --- EVENT ATTACHMENTS ---

  function attachEventListeners() {
    // 1. Navigation Tabs
    const navButtons = document.querySelectorAll('.nav-item-btn');
    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        triggerHaptic(20);
        const wasActive = btn.classList.contains('active');
        navButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const tabTarget = btn.getAttribute('data-tab');

        // تنظيف وإغلاق أي نوافذ عائمة أو أدراج أو طبقات شفافة من صفحة المصحف
        if (window.MushafViewer && typeof window.MushafViewer.closeDrawer === 'function') {
          try { window.MushafViewer.closeDrawer(); } catch (_) { }
        }
        const mushafDrawer = document.getElementById('mushafSurahDrawer');
        if (mushafDrawer) mushafDrawer.hidden = true;
        const mushafDrawerBackdrop = document.getElementById('mushafDrawerBackdrop');
        if (mushafDrawerBackdrop) {
          mushafDrawerBackdrop.hidden = true;
          mushafDrawerBackdrop.style.display = 'none';
        }
        const audioDownloadBackdrop = document.getElementById('audioDownloadBackdrop');
        if (audioDownloadBackdrop) audioDownloadBackdrop.hidden = true;
        const audioDownloadModal = document.getElementById('audioDownloadModal');
        if (audioDownloadModal) audioDownloadModal.hidden = true;
        const reciterModalBackdrop = document.getElementById('reciterModalBackdrop');
        if (reciterModalBackdrop) reciterModalBackdrop.hidden = true;
        const reciterPickerModal = document.getElementById('reciterPickerModal');
        if (reciterPickerModal) reciterPickerModal.hidden = true;
        const pageNotesBackdrop = document.getElementById('pageNotesBackdrop');
        if (pageNotesBackdrop) pageNotesBackdrop.hidden = true;
        const pageNotesModal = document.getElementById('pageNotesModal');
        if (pageNotesModal) pageNotesModal.hidden = true;
        const actionSheetBackdrop = document.getElementById('actionSheetBackdrop');
        if (actionSheetBackdrop) {
          actionSheetBackdrop.classList.remove('active', 'open');
          actionSheetBackdrop.hidden = true;
        }
        const tafseerBackdrop = document.getElementById('tafseerModalBackdrop');
        if (tafseerBackdrop) tafseerBackdrop.hidden = true;
        const tafseerModal = document.getElementById('ayahTafseerModal');
        if (tafseerModal) {
          tafseerModal.classList.remove('active', 'open');
          tafseerModal.style.display = 'none';
        }
        document.body.classList.remove('drawer-open-lock');

        // إخفاء جميع الواجهات بحزم وإظهار الواجهة المطلوبة فقط
        document.querySelectorAll('.main-view-section').forEach(view => {
          view.classList.remove('active');
          view.style.display = 'none';
          view.setAttribute('hidden', '');
        });

        const targetView = document.getElementById(tabTarget);
        if (targetView) {
          targetView.classList.add('active');
          targetView.classList.remove('hidden', 'd-none');
          targetView.removeAttribute('hidden');
          targetView.style.display = 'block';
        }

        document.body.classList.toggle('mushaf-tab-active', tabTarget === 'view-mushaf');

        if (tabTarget === 'view-mushaf' && window.MushafViewer && typeof window.MushafViewer.onTabActivated === 'function') {
          window.MushafViewer.onTabActivated();
        }

        // إذا تم النقر على تبويب الأدوات:
        if (tabTarget === 'view-tools') {
          if (wasActive) {
            hideToolsSubpages();
          } else {
            ensureToolsViewVisible();
          }
        }

        // إذا تم النقر على تبويب الإعدادات:
        if (tabTarget === 'view-settings') {
          if (wasActive) {
            hideSettingsSubpages();
          } else {
            const visibleSubpage = document.querySelector('#view-settings .settings-subpage:not([hidden])');
            if (!visibleSubpage || visibleSubpage.style.display === 'none') {
              hideSettingsSubpages();
            }
          }
        }

        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // 2. Quick verse increments
    const add1VerseBtn = document.getElementById('quickAdd1Verse');
    if (add1VerseBtn) {
      add1VerseBtn.addEventListener('click', () => {
        triggerHaptic(20);
        const max = parseInt(AppState.surahConfig.totalVerses) || 286;
        if (AppState.surahConfig.currentVerse < max) {
          AppState.surahConfig.currentVerse += 1;
          afterVersesAdded(1);
          renderSurahCard();
          persistState();
          showToast(`وصلت للآية ${AppState.surahConfig.currentVerse}`);
        }
      });
    }

    const add5VerseBtn = document.getElementById('quickAdd5Verses');
    if (add5VerseBtn) {
      add5VerseBtn.addEventListener('click', () => {
        triggerHaptic(25);
        const max = parseInt(AppState.surahConfig.totalVerses) || 286;
        const before5 = AppState.surahConfig.currentVerse;
        AppState.surahConfig.currentVerse = Math.min(max, before5 + 5);
        afterVersesAdded(AppState.surahConfig.currentVerse - before5);
        renderSurahCard();
        persistState();
        showToast(`وصلت للآية ${AppState.surahConfig.currentVerse}`);
      });
    }

    // تفعيل وضع تثبيت السورة المعزول مباشرة في الصفحة الرئيسية (خيار مبكر اختياري للمستخدم)
    function transitionToTathbeetStage() {
      const targetName = (AppState.surahConfig && AppState.surahConfig.name) || 'الأنفال';
      activateConsolidationModeForSurah(targetName, { silent: false });
    }

    const btnGoToCons = document.getElementById('btnGoToConsolidation');
    if (btnGoToCons) {
      btnGoToCons.addEventListener('click', () => {
        triggerHaptic(20);
        transitionToTathbeetStage();
        const secCons = document.getElementById('sectionConsolidationCard');
        if (secCons && typeof secCons.scrollIntoView === 'function') {
          try { secCons.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { }
        }
      });
    }

    const btnExitCons = document.getElementById('btnExitConsolidation');
    if (btnExitCons) {
      btnExitCons.addEventListener('click', () => {
        triggerHaptic(15);
        AppState.isConsolidationMode = false;
        if (AppState.surahConfig) AppState.surahConfig.consolidationPausedManual = true;
        if (AppState.tathbeetState) AppState.tathbeetState.isConsolidationMode = false;
        try { localStorage.removeItem('seraj_tathbeet_mode'); } catch (_) { }
        persistState();
        renderAll();
        showToast('رجعنا لوضع الحفظ العادي');
      });
    }

    function transitionToNextSurah() {
      const oldName = (AppState.surahConfig && AppState.surahConfig.name) || 'الفاتحة';
      const nextSurahObj = getNextSurahInfo(oldName);
      if (!nextSurahObj) {
        showToast('ما شاء الله! وصلت لآخر سورة في المصحف');
        return;
      }
      finalizeSurahAdvanceToNextSurah(oldName, { silent: false });
      showToast(`عاش، ختمت سورة ${oldName} وبدأنا بسورة ${nextSurahObj.name}`);
    }
    window.transitionToNextSurah = transitionToNextSurah;

    // 3. Checklist Interactions (دعم ديناميكي لكافة المهام المخصصة)
    function isDailyReviewCompleted(log) {
      if (!log) return false;
      const revTasks = getCustomDailyTasks('review');
      if (!revTasks.length) return false;
      const primaryRev = revTasks.find(t => t.builtinKey === 'dailyReview' || t.id === 'rev_daily');
      if (primaryRev) {
        return getDailyTaskProgress(log, primaryRev) >= Math.max(1, primaryRev.count);
      }
      return revTasks.every(t => getDailyTaskProgress(log, t) >= Math.max(1, t.count));
    }

    function syncProfileCycleState(day) {
      try {
        const prof = JSON.parse(localStorage.getItem('tibyan_user_profile')) || {};
        if (!prof.schedule) prof.schedule = {};
        prof.schedule.activeCycleDay = day;
        prof.schedule.reviewDirection = getReviewDirection();
        localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
        if (window.quranStorage && window.quranStorage.uid) {
          localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
        }
      } catch (_) { }
    }

    function handleReviewProgressToggle(log) {
      if (!log) return;
      const totalDays = getCycleDaysCount();
      const completed = isDailyReviewCompleted(log);

      if (completed && !log.reviewStepAdvanced) {
        const completedDay = Math.min(totalDays, Math.max(1, parseInt(log.cycleDay, 10) || getCycleDayForDate(AppState.selectedDate)));
        const nextDay = stepCycleDay(completedDay, totalDays, getReviewDirection());
        log.cycleDay = completedDay;
        log.reviewStepAdvanced = true;
        AppState.activeCycleDay = nextDay;
        AppState.cycleAnchor = { date: getNextReviewDateString(AppState.selectedDate), cycleDay: nextDay };
        syncProfileCycleState(nextDay);
        renderDailyChecklist();
        persistState();
        if (typeof renderTenDayScheduleTable === 'function') renderTenDayScheduleTable();
        showToast(`عاش، خلّصت المراجعة، موعدنا مع اليوم ${nextDay}`);
        return;
      }

      if (!completed && log.reviewStepAdvanced) {
        const restoredDay = Math.min(totalDays, Math.max(1, parseInt(log.cycleDay, 10) || AppState.activeCycleDay || 1));
        log.reviewStepAdvanced = false;
        AppState.activeCycleDay = restoredDay;
        AppState.cycleAnchor = { date: AppState.selectedDate, cycleDay: restoredDay };
        syncProfileCycleState(restoredDay);
        renderDailyChecklist();
        persistState();
        if (typeof renderTenDayScheduleTable === 'function') renderTenDayScheduleTable();
        return;
      }

      renderDailyChecklist();
      persistState();
    }

    function applyDynamicDailyTaskChange(task, nextVal) {
      if (!task) return;
      const log = getCurrentDailyLog();
      const target = Math.max(1, Math.min(50, parseInt(task.count, 10) || 1));
      const clampedVal = setDailyTaskProgress(log, task, nextVal);

      if (clampedVal >= target) {
        const key = task.builtinKey || task.id;
        if (key === 'prevSurahQuarters' || task.id === 'cons_prev_quarters') {
          const prevSurahName = getPreviousSurahName();
          const { quarters } = getSurahQuarters(prevSurahName);
          const activeQuarter = quarters.find(q => q.num === (log.prevSurahQuarter || 1)) || quarters[0];
          showToast(`كفو، سمّعت الربع ${activeQuarter.num}`);
        } else if (target > 1) {
          showToast(`كفو، تم إنجاز المهمة (${task.name})`);
        } else {
          showToast('كفو، تم إنجاز المهمة');
        }
      }

      if (task.section === 'review' || task.builtinKey === 'dailyReview' || task.id === 'rev_daily') {
        handleReviewProgressToggle(log);
      } else {
        renderDailyChecklist();
        persistState();
      }
    }

    ['dailyMemoTasksList', 'dailyConsolidationTasksList', 'dailyReviewTasksList'].forEach(containerId => {
      const el = document.getElementById(containerId);
      if (!el || el.dataset.bound) return;
      el.dataset.bound = '1';

      el.addEventListener('click', (e) => {
        if (e.target.closest('.prev-quarter-pill-wrapper')) return;

        const decBtn = e.target.closest('.dynamic-task-dec');
        if (decBtn) {
          e.stopPropagation();
          triggerHaptic(15);
          const id = decBtn.getAttribute('data-task-id');
          const task = getCustomDailyTasks().find(t => t.id === id);
          if (!task) return;
          const log = getCurrentDailyLog();
          const cur = getDailyTaskProgress(log, task);
          if (cur > 0) applyDynamicDailyTaskChange(task, cur - 1);
          return;
        }

        const incBtn = e.target.closest('.dynamic-task-inc');
        if (incBtn) {
          e.stopPropagation();
          triggerHaptic(20);
          const id = incBtn.getAttribute('data-task-id');
          const task = getCustomDailyTasks().find(t => t.id === id);
          if (!task) return;
          const log = getCurrentDailyLog();
          const cur = getDailyTaskProgress(log, task);
          const target = Math.max(1, Math.min(50, parseInt(task.count, 10) || 1));
          if (cur < target) {
            applyDynamicDailyTaskChange(task, cur + 1);
          } else {
            showToast('خلّصت التكرار المحدد من قبل');
          }
          return;
        }

        const card = e.target.closest('.dynamic-check-task-card');
        if (card) {
          triggerHaptic(15);
          const id = card.getAttribute('data-task-id');
          const task = getCustomDailyTasks().find(t => t.id === id);
          if (!task) return;
          const log = getCurrentDailyLog();
          const cur = getDailyTaskProgress(log, task);
          applyDynamicDailyTaskChange(task, cur >= 1 ? 0 : 1);
        }
      });

      el.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          const card = e.target.closest('.dynamic-check-task-card');
          if (card) {
            e.preventDefault();
            card.click();
          }
        }
      });
    });

    // بطاقتا مهام سرد وحصيلة الأسبوع (يوم السرد: سرد الحفظ وسرد المراجعة)
    const memoExamCard = document.getElementById('weeklyMemoExamCard');
    if (memoExamCard) {
      memoExamCard.addEventListener('click', () => {
        triggerHaptic(15);
        const log = getCurrentDailyLog();
        log.weeklyMemoExamCheck = !log.weeklyMemoExamCheck;
        log.weeklyExamCheck = !!(log.weeklyMemoExamCheck && log.weeklyReviewExamCheck);
        renderDailyChecklist();
        renderDateScroller();
        persistState();
      });
    }

    const reviewExamCard = document.getElementById('weeklyReviewExamCard');
    if (reviewExamCard) {
      reviewExamCard.addEventListener('click', () => {
        triggerHaptic(15);
        const log = getCurrentDailyLog();
        log.weeklyReviewExamCheck = !log.weeklyReviewExamCheck;
        log.weeklyExamCheck = !!(log.weeklyMemoExamCheck && log.weeklyReviewExamCheck);
        renderDailyChecklist();
        renderDateScroller();
        persistState();
      });
    }

    // بطاقة وزر اختبار وحصيلة الأسبوع (للتوافق)
    const examCheckCard = document.getElementById('weeklyExamCheckboxCard');
    if (examCheckCard) {
      examCheckCard.addEventListener('click', () => {
        triggerHaptic(15);
        const log = getCurrentDailyLog();
        const nextState = !log.weeklyExamCheck;
        log.weeklyExamCheck = nextState;
        log.weeklyMemoExamCheck = nextState;
        log.weeklyReviewExamCheck = nextState;
        renderDailyChecklist();
        renderDateScroller();
        persistState();
      });
    }

    const btnTestWeeklyMemo = document.getElementById('btnTestWeeklyMemo');
    if (btnTestWeeklyMemo) {
      btnTestWeeklyMemo.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerHaptic(20);
        if (typeof window.openSurpriseTestWithScope === 'function') {
          window.openSurpriseTestWithScope('weekly_memo');
        }
      });
    }

    const btnTestWeeklyReview = document.getElementById('btnTestWeeklyReview');
    if (btnTestWeeklyReview) {
      btnTestWeeklyReview.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerHaptic(20);
        if (typeof window.openSurpriseTestWithScope === 'function') {
          window.openSurpriseTestWithScope('weekly_review');
        }
      });
    }

    const startWeeklyExamBtn = document.getElementById('startWeeklyExamBtn');
    if (startWeeklyExamBtn) {
      startWeeklyExamBtn.addEventListener('click', () => {
        triggerHaptic(20);
        if (typeof window.openSurpriseTestWithScope === 'function') {
          window.openSurpriseTestWithScope('weekly_all');
        } else {
          const cardOpen = document.getElementById('cardOpenSurpriseTest');
          if (cardOpen) {
            cardOpen.click();
          } else if (typeof window.showToolsSubpage === 'function') {
            window.showToolsSubpage('surpriseTestSubpage');
          }
        }
      });
    }

    // بطاقة وزر الاختبار الأسبوعي المخصص (حالة «اختبار»)
    const weeklyTestDoneCard = document.getElementById('weeklyTestDoneCard');
    if (weeklyTestDoneCard) {
      weeklyTestDoneCard.addEventListener('click', () => {
        triggerHaptic(15);
        const log = getCurrentDailyLog();
        log.weeklyTestCheck = !log.weeklyTestCheck;
        if (log.weeklyTestCheck) {
          showToast('كفو، سجّلنا لك إتمام الاختبار الأسبوعي');
        }
        renderDailyChecklist();
        renderDateScroller();
        persistState();
      });
    }

    const startWeeklyMemoTestBtn = document.getElementById('startWeeklyMemoTestBtn');
    if (startWeeklyMemoTestBtn) {
      startWeeklyMemoTestBtn.addEventListener('click', () => {
        triggerHaptic(20);
        if (typeof window.openSurpriseTestWithScope === 'function') {
          window.openSurpriseTestWithScope('weekly_memo');
        } else {
          const cardOpen = document.getElementById('cardOpenSurpriseTest');
          if (cardOpen) {
            cardOpen.click();
          } else if (typeof window.showToolsSubpage === 'function') {
            window.showToolsSubpage('surpriseTestSubpage');
          }
        }
      });
    }

    window.markWeeklyTestCompleted = (scope) => {
      const targetDate = AppState.selectedDate || getTodayDateString();
      const routine = getRoutineForDate(targetDate);
      const dayMode = getRoutineDayMode(routine);
      if (scope !== 'weekly_memo' && scope !== 'weekly_all' && dayMode !== 'test') return;

      if (!AppState.dailyLogs) AppState.dailyLogs = {};
      if (!AppState.dailyLogs[targetDate]) {
        AppState.dailyLogs[targetDate] = createEmptyDailyLog(AppState.activeCycleDay || 1);
      }
      const log = ensureLog(AppState.dailyLogs[targetDate]);
      if (dayMode === 'test' || scope === 'weekly_memo' || scope === 'weekly_all') {
        log.weeklyTestCheck = true;
      }
      if (dayMode === 'sard') {
        if (scope === 'weekly_memo' || scope === 'weekly_all') log.weeklyMemoExamCheck = true;
        if (scope === 'weekly_all') log.weeklyReviewExamCheck = true;
        log.weeklyExamCheck = !!(log.weeklyMemoExamCheck && log.weeklyReviewExamCheck);
      }
      renderAll();
      persistState();
    };

    const advanceCycleDayBtn = document.getElementById('advanceCycleDayBtn');
    if (advanceCycleDayBtn) {
      advanceCycleDayBtn.addEventListener('click', () => {
        triggerHaptic(20);
        const totalDays = getCycleDaysCount();
        const currentDay = AppState.activeCycleDay || getCycleDayForDate(AppState.selectedDate);
        const nextDay = stepCycleDay(currentDay, totalDays, getReviewDirection());
        AppState.activeCycleDay = nextDay;
        const log = getCurrentDailyLog();
        log.cycleDay = nextDay;
        log.reviewStepAdvanced = false;
        AppState.cycleAnchor = { date: AppState.selectedDate, cycleDay: nextDay };
        syncProfileCycleState(nextDay);
        persistState();
        renderAll();
        showToast(`انتقلنا لليوم ${nextDay}`);
      });
    }

    // Accordion controls for Schedule page
    const cycleHeader = document.getElementById('cycleScheduleHeader');
    const cycleSection = document.getElementById('cycleScheduleSection');
    if (cycleHeader && cycleSection) {
      cycleHeader.addEventListener('click', () => {
        triggerHaptic(15);
        const isOpen = cycleSection.classList.contains('open');
        cycleSection.classList.toggle('open', !isOpen);
        cycleSection.classList.toggle('collapsed', isOpen);
        cycleHeader.setAttribute('aria-expanded', String(!isOpen));
      });
    }

    const weeklyHeader = document.getElementById('weeklyScheduleHeader');
    const weeklySection = document.getElementById('weeklyScheduleSection');
    if (weeklyHeader && weeklySection) {
      weeklyHeader.addEventListener('click', () => {
        triggerHaptic(15);
        const isOpen = weeklySection.classList.contains('open');
        weeklySection.classList.toggle('open', !isOpen);
        weeklySection.classList.toggle('collapsed', isOpen);
        weeklyHeader.setAttribute('aria-expanded', String(!isOpen));
      });
    }

    const applyDaysBtn = document.getElementById('applyDaysCountBtn');
    if (applyDaysBtn) {
      applyDaysBtn.addEventListener('click', () => {
        triggerHaptic(20);
        const input = document.getElementById('reviewDaysCountInput');
        if (input) {
          const val = parseInt(input.value);
          if (val && val > 0) updateCycleDaysCount(val, true);
        }
      });
    }

    const reviewDaysInput = document.getElementById('reviewDaysCountInput');
    if (reviewDaysInput) {
      reviewDaysInput.addEventListener('change', (e) => {
        const val = parseInt(e.target.value);
        if (val && val > 0 && val !== getCycleDaysCount()) {
          triggerHaptic(20);
          updateCycleDaysCount(val, true);
        }
      });
    }

    const saveCycleBtn = document.getElementById('saveCycleScheduleBtn');
    if (saveCycleBtn) {
      saveCycleBtn.addEventListener('click', () => saveCycleSchedule());
    }


    const saveWeeklyBtn = document.getElementById('saveWeeklyScheduleBtn');
    if (saveWeeklyBtn) {
      saveWeeklyBtn.addEventListener('click', () => saveWeeklySchedule());
    }

    // 4. Voice Recorder Controls
    const startRecordBtn = document.getElementById('startRecordBtn');
    const recordTimer = document.getElementById('recordTimer');

    if (startRecordBtn) {
      startRecordBtn.addEventListener('click', async () => {
        triggerHaptic(30);
        if (window.quranRecorder.isRecording) {
          window.quranRecorder.stopRecording();
          startRecordBtn.classList.remove('recording');
          startRecordBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
            <span>بدء التسجيل</span>
          `;
        } else {
          const log = getCurrentDailyLog();
          let nextSlot = 0;
          if (log.audioRecordingChecks[0] && !log.audioRecordingChecks[1]) nextSlot = 1;
          else if (log.audioRecordingChecks[0] && log.audioRecordingChecks[1]) nextSlot = 2;

          const started = await window.quranRecorder.startRecording(
            nextSlot,
            (timeStr) => {
              if (recordTimer) recordTimer.textContent = timeStr;
            },
            (slotIdx) => {
              log.audioRecordingChecks[slotIdx] = true;
              renderDailyChecklist();
              renderAudioSlots();
              persistState();
              showToast(`تم، حفظنا التسجيل ${slotIdx + 1}`);
            }
          );

          if (started) {
            startRecordBtn.classList.add('recording');
            startRecordBtn.innerHTML = `
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;"><rect x="6" y="6" width="12" height="12"></rect></svg>
              <span>إيقاف التسجيل</span>
            `;
          }
        }
      });
    }

    // 5. Save Surah Settings
    const saveSurahSettingsBtn = document.getElementById('saveSurahSettingsBtn');
    if (saveSurahSettingsBtn) {
      saveSurahSettingsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        triggerHaptic(20);
        const nameVal = document.getElementById('settingsSurahName').value.trim();
        const totalVal = parseInt(document.getElementById('settingsTotalVerses').value) || 1;
        const currentVal = parseInt(document.getElementById('settingsCurrentVerse').value) || 0;
        const targetVal = parseInt(document.getElementById('settingsDailyTarget').value) || 5;
        const cycleVal = parseInt(document.getElementById('settingsActiveCycleDay').value) || 1;

        const prevName = AppState.surahConfig.name, prevVerse = parseInt(AppState.surahConfig.currentVerse) || 0;
        const nextName = nameVal || 'البقرة';
        if (prevName !== nextName) {
          AppState.surahConfig.surahMemorizedDate = null;
          AppState.surahConfig.consolidationCompletedDate = null;
          AppState.surahConfig.consolidationCompletedSurah = null;
          AppState.surahConfig.consolidationPausedManual = false;
          AppState.isConsolidationMode = false;
          try {
            localStorage.removeItem('seraj_tathbeet_mode');
            localStorage.removeItem('seraj_surah_memorized_date');
            localStorage.removeItem('seraj_consolidation_completed_date');
            localStorage.removeItem('seraj_consolidation_completed_surah');
          } catch (_) { }
        }
        AppState.surahConfig.name = nextName;
        AppState.surahConfig.totalVerses = totalVal;
        AppState.surahConfig.currentVerse = Math.min(totalVal, currentVal);
        const delta = AppState.surahConfig.currentVerse - prevVerse;
        if (prevName === AppState.surahConfig.name && delta > 0) afterVersesAdded(delta); else syncCompletion();
        AppState.surahConfig.dailyTarget = targetVal;
        const prevSurahVal = document.getElementById('settingsPrevSurahSelect') ? document.getElementById('settingsPrevSurahSelect').value : '';
        if (prevSurahVal) {
          AppState.surahConfig.previousSurah = prevSurahVal;
        }
        const reverseOrderCheckbox = document.getElementById('settingsReverseMemorizationOrder');
        if (reverseOrderCheckbox) {
          AppState.reverseMemorizationOrder = reverseOrderCheckbox.checked;
        }
        AppState.activeCycleDay = Math.min(10, Math.max(1, cycleVal));

        const log = getCurrentDailyLog();
        log.cycleDay = AppState.activeCycleDay;

        persistState();
        renderAll();
        showToast('تم، حفظنا خطتك');

        hideSettingsSubpages();

        const homeNav = document.querySelector('.nav-item-btn[data-tab="view-home"]');
        if (homeNav) homeNav.click();
      });
    }

    // 5.1 Settings User Name Live Sync
    const settingsNameInput = document.getElementById('settingsUserNameInput');
    if (settingsNameInput && !settingsNameInput._hasListener) {
      settingsNameInput._hasListener = true;
      settingsNameInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (val) {
          localStorage.setItem('tibyan_user_name', val);
        } else {
          localStorage.removeItem('tibyan_user_name');
        }
        renderDateScroller();
        const accName = document.getElementById('accountName');
        if (accName && (!window.quranStorage || !window.quranStorage.uid || window.quranStorage.uid === 'guest_user')) {
          accName.textContent = val || 'حساب زائر محلي';
        }
      });
    }

    // 5.1 Save Plan Settings
    const savePlanSettingsBtn = document.getElementById('savePlanSettingsBtn');
    if (savePlanSettingsBtn) {
      savePlanSettingsBtn.addEventListener('click', () => {
        triggerHaptic(20);
        if (!AppState.planConfig) AppState.planConfig = defaultPlanConfig();

        const getCheck = (id, def) => { const el = document.getElementById(id); return el ? el.checked : def; };
        const getVal = (id, def) => { const el = document.getElementById(id); return el ? (parseInt(el.value, 10) || def) : def; };

        AppState.planConfig.memoRep = {
          enabled: getCheck('planMemoRepEnabled', true),
          target: getVal('planMemoRepTarget', 10)
        };
        AppState.planConfig.listening = {
          enabled: getCheck('planListeningEnabled', true),
          target: getVal('planListeningTarget', 3)
        };
        AppState.planConfig.recording = {
          enabled: getCheck('planRecordingEnabled', true),
          target: getVal('planRecordingTarget', 3)
        };
        AppState.planConfig.friend = {
          enabled: getCheck('planFriendEnabled', true),
          target: getVal('planFriendTarget', 2)
        };
        AppState.planConfig.nearReview = {
          enabled: getCheck('planNearReviewEnabled', true)
        };
        AppState.planConfig.distantReview = {
          enabled: getCheck('planDistantReviewEnabled', true)
        };
        AppState.planConfig.consolidation = {
          enabled: getCheck('planConsolidationEnabled', true),
          target: getVal('planConsolidationTarget', 5)
        };

        persistState();
        renderAll();
        showToast('تم، حفظنا خطتك');

        hideSettingsSubpages();
      });
    }

    // 6. Data Backup & Restore
    const exportDataBtn = document.getElementById('exportDataBtn');
    if (exportDataBtn) {
      exportDataBtn.addEventListener('click', () => {
        triggerHaptic(20);
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(AppState, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", `quran_tracker_backup_${getTodayDateString()}.json`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        showToast('تم تصدير نسختك الاحتياطية');
      });
    }

    const importFileInput = document.getElementById('importFileInput');
    if (importFileInput) {
      importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            const imported = JSON.parse(event.target.result);
            if (imported.surahConfig) AppState.surahConfig = imported.surahConfig;
            if (imported.activeCycleDay) AppState.activeCycleDay = imported.activeCycleDay;
            if (imported.tenDaySchedule) AppState.tenDaySchedule = imported.tenDaySchedule;
            if (imported.weeklySchedule) AppState.weeklySchedule = imported.weeklySchedule;
            if (imported.dailyLogs) AppState.dailyLogs = imported.dailyLogs;
            if (Array.isArray(imported.completedSurahs)) AppState.completedSurahs = imported.completedSurahs;
            if (Array.isArray(imported.customDailyTasks)) saveCustomDailyTasksToStorage(imported.customDailyTasks);

            await persistState();
            renderAll();
            if (typeof window.renderTasksCustomizerSubpage === 'function') window.renderTasksCustomizerSubpage();
            showToast('تم، رجّعنا بياناتك بنجاح');
          } catch (err) {
            alert('هذا الملف مو صالح أو تالف.');
          }
        };
        reader.readAsText(file);
      });
    }

    // Keyboard accessibility for checkboxes
    document.querySelectorAll('[role="checkbox"]').forEach(el => {
      el.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          el.click();
        }
      });
    });

    // 7. Settings Sub-pages Navigation
    const openUnifiedPlanBtn = document.getElementById('openUnifiedPlanSettingsBtn');
    const backUnifiedPlanBtn = document.getElementById('backFromUnifiedPlanBtn');

    if (openUnifiedPlanBtn) {
      openUnifiedPlanBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsUnifiedPlanSubpage');
        if (typeof window.initUnifiedPlanSettings === 'function') {
          window.initUnifiedPlanSettings();
        }
        if (typeof window.populateUnifiedPlanForm === 'function') {
          window.populateUnifiedPlanForm();
        }
      });
    }
    if (backUnifiedPlanBtn) {
      backUnifiedPlanBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }


    const openSurahBtn = document.getElementById('openSurahSettingsSubpageBtn');
    const backSurahBtn = document.getElementById('backFromSurahSettingsBtn');
    const openPlanBtn = document.getElementById('openPlanSettingsSubpageBtn');
    const backPlanBtn = document.getElementById('backFromPlanSettingsBtn');
    const openReportsBtn = document.getElementById('openReportsSubpageBtn');
    const backReportsBtn = document.getElementById('backFromReportsBtn');
    const openBackupBtn = document.getElementById('openBackupSubpageBtn');
    const backBackupBtn = document.getElementById('backFromBackupBtn');
    const openDownloadBtn = document.getElementById('openDownloadMushafBtn');
    const openUrgentRowBtn = document.getElementById('openUrgentExamSettingsRowBtn');
    const openUrgentBtn = document.getElementById('openUrgentExamBtn');

    if (openSurahBtn) {
      openSurahBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsSurahSubpage');
        populateSettingsForm();
      });
    }
    if (backSurahBtn) {
      backSurahBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    if (openPlanBtn) {
      openPlanBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsPlanSubpage');
        populatePlanSettingsForm();
      });
    }
    if (backPlanBtn) {
      backPlanBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    if (openReportsBtn) {
      openReportsBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsReportsSubpage');
        renderReports();
      });
    }
    if (backReportsBtn) {
      backReportsBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    if (openBackupBtn) {
      openBackupBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsBackupSubpage');
      });
    }
    if (backBackupBtn) {
      backBackupBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    if (openDownloadBtn) {
      openDownloadBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsDownloadSubpage');
      });
    }
    const backDownloadBtn = document.getElementById('backFromDownloadBtn');
    if (backDownloadBtn) {
      backDownloadBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    const openNotifSubpageBtn = document.getElementById('openNotificationsSubpageBtn');
    const backFromNotifBtn = document.getElementById('backFromNotificationsBtn');
    if (openNotifSubpageBtn) {
      openNotifSubpageBtn.addEventListener('click', () => {
        triggerHaptic(15);
        showSettingsSubpage('settingsNotificationsSubpage');
        syncNotificationSettingsUI();
      });
      openNotifSubpageBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openNotifSubpageBtn.click();
        }
      });
    }
    if (backFromNotifBtn) {
      backFromNotifBtn.addEventListener('click', () => {
        triggerHaptic(15);
        hideSettingsSubpages();
      });
    }

    // 7.1 الصفحة الفرعية: تخصيص المهام
    function renderTasksCustomizerSubpage() {
      const sections = ['memo', 'consolidation', 'review'];
      const tasks = getCustomDailyTasks();
      sections.forEach(sec => {
        const listEl = document.getElementById(`tasksCustomizerList_${sec}`);
        const badgeEl = document.getElementById(`tasksCountBadge_${sec}`);
        const secTasks = tasks.filter(t => t.section === sec);

        if (badgeEl) {
          badgeEl.textContent = formatArPlural(secTasks.length, 'مهام', 'مهمة', 'مهمتان', 'مهام', 'مهمة');
        }
        if (!listEl) return;

        if (!secTasks.length) {
          listEl.innerHTML = `<div class="tasks-customizer-empty">لا توجد مهام في هذا القسم حالياً</div>`;
          return;
        }

        listEl.innerHTML = secTasks.map(t => `
          <div class="task-customizer-row" data-task-id="${esc(t.id)}">
            <input type="text" class="task-customizer-name-input" data-task-id="${esc(t.id)}"
              value="${esc(t.name)}" maxlength="80" aria-label="تعديل اسم المهمة" title="انقر لتعديل اسم المهمة" />
            <div class="task-customizer-controls">
              <div class="task-customizer-stepper">
                <button type="button" class="task-step-btn task-step-dec" data-task-id="${esc(t.id)}"
                  aria-label="إنقاص التكرار" ${t.count <= 1 ? 'disabled' : ''}>−</button>
                <span class="task-step-val" title="عدد مرات التكرار">${t.count}</span>
                <button type="button" class="task-step-btn task-step-inc" data-task-id="${esc(t.id)}"
                  aria-label="زيادة التكرار" ${t.count >= 50 ? 'disabled' : ''}>+</button>
              </div>
              <button type="button" class="task-customizer-delete-btn" data-task-id="${esc(t.id)}"
                aria-label="حذف المهمة" title="حذف المهمة">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          </div>
        `).join('');
      });
    }
    window.renderTasksCustomizerSubpage = renderTasksCustomizerSubpage;

    const openTasksCustomizerBtn = document.getElementById('openTasksCustomizerSubpageBtn');
    const backFromTasksBtn = document.getElementById('backFromTasksCustomizerBtn');
    const tasksSubpageEl = document.getElementById('settingsTasksSubpage');

    if (openTasksCustomizerBtn) {
      openTasksCustomizerBtn.addEventListener('click', () => {
        triggerHaptic(15);
        showSettingsSubpage('settingsTasksSubpage');
        renderTasksCustomizerSubpage();
      });
      openTasksCustomizerBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openTasksCustomizerBtn.click();
        }
      });
    }
    if (backFromTasksBtn) {
      backFromTasksBtn.addEventListener('click', () => {
        triggerHaptic(15);
        hideSettingsSubpages();
      });
    }

    if (tasksSubpageEl && !tasksSubpageEl.dataset.bound) {
      tasksSubpageEl.dataset.bound = '1';

      const commitCustomTasksMutation = (nextList, toastMsg) => {
        saveCustomDailyTasksToStorage(nextList);
        renderTasksCustomizerSubpage();
        renderAll();
        persistState();
        if (toastMsg) showToast(toastMsg);
      };

      const closeQuickAddForSection = (sec) => {
        const box = document.getElementById(`quickAddBox_${sec}`);
        const nameEl = document.getElementById(`quickAddName_${sec}`);
        const countEl = document.getElementById(`quickAddCount_${sec}`);
        const triggerBtn = document.getElementById(`openQuickAddBtn_${sec}`);
        if (box) box.hidden = true;
        if (nameEl) nameEl.value = '';
        if (countEl) countEl.value = '1';
        if (triggerBtn) triggerBtn.hidden = false;
      };

      const submitQuickAddForSection = (sec) => {
        const nameEl = document.getElementById(`quickAddName_${sec}`);
        const countEl = document.getElementById(`quickAddCount_${sec}`);
        const rawName = (nameEl ? nameEl.value : '').trim();
        if (!rawName) {
          showToast('اكتب اسم المهمة أول');
          if (nameEl) nameEl.focus();
          return;
        }
        const countVal = Math.max(1, Math.min(50, parseInt(countEl ? countEl.value : '1', 10) || 1));
        const nextList = [...getCustomDailyTasks()];
        nextList.push({
          id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          section: sec,
          name: rawName,
          count: countVal
        });
        closeQuickAddForSection(sec);
        commitCustomTasksMutation(nextList, 'أضفنا المهمة ليومك');
      };

      tasksSubpageEl.addEventListener('click', (e) => {
        const decBtn = e.target.closest('.task-step-dec');
        if (decBtn) {
          triggerHaptic(12);
          const id = decBtn.getAttribute('data-task-id');
          const nextList = getCustomDailyTasks().map(t => t.id === id ? Object.assign({}, t, { count: Math.max(1, t.count - 1) }) : t);
          commitCustomTasksMutation(nextList);
          return;
        }

        const incBtn = e.target.closest('.task-step-inc');
        if (incBtn) {
          triggerHaptic(12);
          const id = incBtn.getAttribute('data-task-id');
          const nextList = getCustomDailyTasks().map(t => t.id === id ? Object.assign({}, t, { count: Math.min(50, t.count + 1) }) : t);
          commitCustomTasksMutation(nextList);
          return;
        }

        const delBtn = e.target.closest('.task-customizer-delete-btn');
        if (delBtn) {
          triggerHaptic(18);
          const id = delBtn.getAttribute('data-task-id');
          const nextList = getCustomDailyTasks().filter(t => t.id !== id);
          commitCustomTasksMutation(nextList, 'شِلنا المهمة');
          return;
        }

        const openAddBtn = e.target.closest('.task-customizer-add-btn');
        if (openAddBtn) {
          triggerHaptic(12);
          const sec = openAddBtn.getAttribute('data-section');
          const box = document.getElementById(`quickAddBox_${sec}`);
          const nameEl = document.getElementById(`quickAddName_${sec}`);
          const countEl = document.getElementById(`quickAddCount_${sec}`);
          if (box) box.hidden = false;
          if (countEl) countEl.value = '1';
          openAddBtn.hidden = true;
          if (nameEl) nameEl.focus();
          return;
        }

        const qDec = e.target.closest('.quick-add-dec');
        if (qDec) {
          triggerHaptic(10);
          const sec = qDec.getAttribute('data-section');
          const countEl = document.getElementById(`quickAddCount_${sec}`);
          if (countEl) {
            const cur = parseInt(countEl.value, 10) || 1;
            countEl.value = String(Math.max(1, cur - 1));
          }
          return;
        }

        const qInc = e.target.closest('.quick-add-inc');
        if (qInc) {
          triggerHaptic(10);
          const sec = qInc.getAttribute('data-section');
          const countEl = document.getElementById(`quickAddCount_${sec}`);
          if (countEl) {
            const cur = parseInt(countEl.value, 10) || 1;
            countEl.value = String(Math.min(50, cur + 1));
          }
          return;
        }

        const qSave = e.target.closest('.task-quick-save-btn');
        if (qSave) {
          triggerHaptic(15);
          submitQuickAddForSection(qSave.getAttribute('data-section'));
          return;
        }

        const qCancel = e.target.closest('.task-quick-cancel-btn');
        if (qCancel) {
          triggerHaptic(10);
          closeQuickAddForSection(qCancel.getAttribute('data-section'));
          return;
        }

        const resetBtn = e.target.closest('#resetCustomDailyTasksBtn');
        if (resetBtn) {
          triggerHaptic(20);
          if (!confirm('متأكد تبي ترجّع المهام الافتراضية لكل الأقسام؟')) return;
          ['memo', 'consolidation', 'review'].forEach(closeQuickAddForSection);
          commitCustomTasksMutation(createDefaultCustomDailyTasks(), 'رجّعنا المهام الافتراضية');
        }
      });

      tasksSubpageEl.addEventListener('change', (e) => {
        const nameInput = e.target.closest('.task-customizer-name-input');
        if (nameInput) {
          const id = nameInput.getAttribute('data-task-id');
          const tasks = getCustomDailyTasks();
          const targetTask = tasks.find(t => t.id === id);
          if (!targetTask) return;
          const nextName = nameInput.value.trim();
          if (!nextName) {
            nameInput.value = targetTask.name;
            showToast('ما يصير تترك اسم المهمة فاضي');
            return;
          }
          if (nextName === targetTask.name) return;
          const nextList = tasks.map(t => t.id === id ? Object.assign({}, t, { name: nextName }) : t);
          commitCustomTasksMutation(nextList, 'تم، عدّلنا اسم المهمة');
          return;
        }

        const qCountInput = e.target.closest('.task-quick-add-num');
        if (qCountInput) {
          qCountInput.value = String(Math.max(1, Math.min(50, parseInt(qCountInput.value, 10) || 1)));
        }
      });

      tasksSubpageEl.addEventListener('keydown', (e) => {
        const nameInput = e.target.closest('.task-customizer-name-input');
        if (nameInput) {
          if (e.key === 'Enter') {
            e.preventDefault();
            nameInput.blur();
          } else if (e.key === 'Escape') {
            const id = nameInput.getAttribute('data-task-id');
            const orig = getCustomDailyTasks().find(t => t.id === id);
            if (orig) nameInput.value = orig.name;
            nameInput.blur();
          }
          return;
        }

        const qNameInput = e.target.closest('.task-quick-add-name');
        if (qNameInput) {
          const sec = (qNameInput.id || '').replace('quickAddName_', '');
          if (e.key === 'Enter') {
            e.preventDefault();
            submitQuickAddForSection(sec);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            closeQuickAddForSection(sec);
          }
        }
      });
    }

    const openMushafSettingsBtn = document.getElementById('openMushafSettingsSubpageBtn');
    const backMushafSettingsBtn = document.getElementById('backFromMushafSettingsBtn');

    if (openMushafSettingsBtn) {
      openMushafSettingsBtn.addEventListener('click', () => {
        showSettingsSubpage('settingsMushafSubpage');
        initMushafSettingsSubpage();
      });
    }
    if (backMushafSettingsBtn) {
      backMushafSettingsBtn.addEventListener('click', () => {
        hideSettingsSubpages();
      });
    }

    function initMushafSettingsSubpage() {
      if (!window.MushafSettingsManager) return;

      const optThematic = document.getElementById('mushafOptThematic');
      const optCurl = document.getElementById('mushafOptCurl');
      const optMutashabihat = document.getElementById('mushafOptMutashabihat');

      function updateUi() {
        if (!window.MushafSettingsManager) return;
        const cur = window.MushafSettingsManager.getSettings();
        const isThematic = cur.layout === 'thematic';
        if (optThematic) {
          optThematic.classList.toggle('checked', isThematic);
          optThematic.setAttribute('aria-checked', isThematic ? 'true' : 'false');
        }

        const isCurl = cur.transition === 'curl';
        if (optCurl) {
          optCurl.classList.toggle('checked', isCurl);
          optCurl.setAttribute('aria-checked', isCurl ? 'true' : 'false');
        }

        const isMutashabihat = cur.mutashabihat === true || cur.mutashabihat === 'true';
        if (optMutashabihat) {
          optMutashabihat.classList.toggle('checked', isMutashabihat);
          optMutashabihat.setAttribute('aria-checked', isMutashabihat ? 'true' : 'false');
        }
      }

      updateUi();

      function bindToggle(card, onToggle) {
        if (!card || card.dataset.boundMushaf) return;
        card.dataset.boundMushaf = '1';
        const handler = () => {
          if (typeof triggerHaptic === 'function') triggerHaptic(15);
          if (window.MushafSettingsManager) {
            const currentSettings = window.MushafSettingsManager.getSettings();
            onToggle(currentSettings);
            window.MushafSettingsManager.saveSettings(currentSettings);
          }
          updateUi();
        };
        card.addEventListener('click', handler);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handler();
          }
        });
      }

      bindToggle(optThematic, (s) => {
        s.layout = (s.layout === 'thematic') ? 'normal' : 'thematic';
      });
      bindToggle(optCurl, (s) => {
        s.transition = (s.transition === 'curl') ? 'slide' : 'curl';
      });
      bindToggle(optMutashabihat, (s) => {
        s.mutashabihat = !s.mutashabihat;
      });
    }

    const backExamBtn = document.getElementById('backFromExamBtn');
    if (openUrgentRowBtn) {
      openUrgentRowBtn.addEventListener('click', () => {
        if (typeof showToolsSubpage === 'function') {
          showToolsSubpage('settingsExamSubpage');
        }
        try {
          populateExamSurahSelects();
          renderUrgentExamModal();
        } catch (err) {
          console.error('Error opening urgent exam row:', err);
        }
      });
    }

    // فلترة بطاقات أدوات الحافظ (الكل، التثبيت، المراجعة، الاختبارات)
    const toolsFilterPills = document.getElementById('toolsFilterPills');
    if (toolsFilterPills) {
      toolsFilterPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.tools-filter-pill');
        if (!pill) return;
        triggerHaptic(12);
        toolsFilterPills.querySelectorAll('.tools-filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        const filterVal = pill.dataset.filter || 'all';
        document.querySelectorAll('#toolsMainPanel .bento-tool-card').forEach(card => {
          const match = (filterVal === 'all' || card.dataset.category === filterVal);
          card.classList.toggle('is-filtered-out', !match);
        });
      });
    }

    document.querySelectorAll('#toolsMainPanel .bento-tool-card').forEach(card => {
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          card.click();
        }
      });
    });

    // زر مراجعة مستعجلة لإختبار داخل صفحة أدوات
    const cardOpenUrgentExam = document.getElementById('cardOpenUrgentExam');
    if (cardOpenUrgentExam) {
      cardOpenUrgentExam.addEventListener('click', () => {
        triggerHaptic(20);
        if (typeof showToolsSubpage === 'function') {
          showToolsSubpage('settingsExamSubpage');
        } else {
          const toolsMain = document.getElementById('toolsMainPanel');
          const examSub = document.getElementById('settingsExamSubpage');
          const qSub = document.getElementById('quarterConsolidationSubpage');
          if (toolsMain) toolsMain.style.display = 'none';
          if (qSub) qSub.style.display = 'none';
          if (examSub) {
            examSub.removeAttribute('hidden');
            examSub.style.display = 'flex';
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
        try {
          populateExamSurahSelects();
          renderUrgentExamModal();
        } catch (err) {
          console.error('Error opening urgent exam card:', err);
        }
      });
    }

    if (openUrgentBtn) {
      openUrgentBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof showToolsSubpage === 'function') {
          showToolsSubpage('settingsExamSubpage');
        }
        try {
          populateExamSurahSelects();
          renderUrgentExamModal();
        } catch (err) {
          console.error('Error opening urgent exam button:', err);
        }
      });
    }

    if (backExamBtn) {
      backExamBtn.addEventListener('click', () => {
        triggerHaptic(15);
        if (typeof hideToolsSubpages === 'function') {
          hideToolsSubpages();
        } else {
          const toolsMain = document.getElementById('toolsMainPanel');
          const examSub = document.getElementById('settingsExamSubpage');
          if (examSub) {
            examSub.style.display = 'none';
            examSub.setAttribute('hidden', '');
          }
          if (toolsMain) {
            toolsMain.removeAttribute('hidden');
            toolsMain.style.display = 'flex';
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      });
    }
  }

  // ======================================================
  // أدوات مساعدة، عدم الإنجاز، التقارير، تسجيل الدخول
  // ======================================================
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (s) => parseDate(s).toLocaleDateString('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const MISSED_LABELS = { memo: 'الحفظ', consolidation: 'التثبيت', review: 'المراجعة' };
  const MISSED_KEYS = ['memo', 'consolidation', 'review'];

  function defaultSurahConfig() { return { name: "البقرة", totalVerses: 286, currentVerse: 0, dailyTarget: 5 }; }

  function resetState() {
    AppState.selectedDate = getTodayDateString();
    AppState.activeCycleDay = 1;
    AppState.cycleAnchor = null;
    AppState.reviewDirection = 'forward';
    AppState.totalCycleDays = 10;
    AppState.reviewSystemMode = 'dual';
    AppState.surahConfig = defaultSurahConfig();
    AppState.tenDaySchedule = JSON.parse(JSON.stringify(DEFAULT_TEN_DAY_SCHEDULE));
    AppState.weeklySchedule = JSON.parse(JSON.stringify(DEFAULT_WEEKLY_SCHEDULE));
    AppState.dailyLogs = {};
    AppState.completedSurahs = [];
    AppState.customDailyTasks = loadCustomDailyTasksFromStorage();
    AppState.urgentExamPlan = null;
    AppState.tathbeetState = null;
    AppState.isConsolidationMode = false;
    try { localStorage.removeItem('seraj_tathbeet_mode'); } catch (_) { }
    AppState.manualConsolidations = [];
    AppState.ayahHighlights = {};
    AppState.pageNotes = {};
  }

  function applyPayload(p) {
    if (!p) return;
    if (p.activeCycleDay) AppState.activeCycleDay = p.activeCycleDay;
    if (p.cycleAnchor) AppState.cycleAnchor = p.cycleAnchor;
    if (p.prevSurahAnchor) AppState.prevSurahAnchor = p.prevSurahAnchor;
    if (p.reviewSystemMode) AppState.reviewSystemMode = p.reviewSystemMode;
    if (p.reviewDirection === 'backward' || p.reviewDirection === 'forward') {
      AppState.reviewDirection = p.reviewDirection;
      try { localStorage.setItem('tibyan_review_direction', p.reviewDirection); } catch (_) { }
    }
    if (p.manualConsolidations) AppState.manualConsolidations = p.manualConsolidations;
    if (p.reverseMemorizationOrder !== undefined) AppState.reverseMemorizationOrder = !!p.reverseMemorizationOrder;

    if (p.totalCycleDays) {
      AppState.totalCycleDays = parseInt(p.totalCycleDays) || 10;
    } else if (Array.isArray(p.tenDaySchedule) && p.tenDaySchedule.length > 0) {
      AppState.totalCycleDays = p.tenDaySchedule.length;
    } else {
      AppState.totalCycleDays = 10;
    }

    if (p.surahConfig) {
      AppState.surahConfig = Object.assign(defaultSurahConfig(), p.surahConfig);
      const tot = parseInt(AppState.surahConfig.totalVerses, 10) || 1;
      const cur = parseInt(AppState.surahConfig.currentVerse, 10) || 0;
      if ((tot > 0 && cur >= tot) || isReadyForConsolidationStatus(p.surahConfig.status)) {
        let recoveredNormal = false;
        try {
          const profStr = localStorage.getItem('tibyan_user_profile');
          if (profStr) {
            const prof = JSON.parse(profStr);
            if (prof && prof.currentTarget && prof.currentTarget.status && !isReadyForConsolidationStatus(prof.currentTarget.status)) {
              const sList = (typeof QURAN_SURAHS !== 'undefined') ? QURAN_SURAHS : (window.QURAN_SURAHS || []);
              const sObj = sList.find(s => s.id === prof.currentTarget.surahId);
              if (sObj && sObj.name !== AppState.surahConfig.name) {
                if (localStorage.getItem('seraj_tathbeet_cleared') !== 'true') {
                  localStorage.setItem('seraj_active_tathbeet_surah', AppState.surahConfig.name);
                }
                AppState.surahConfig.name = sObj.name;
                AppState.surahConfig.totalVerses = sObj.verses;
                AppState.surahConfig.currentVerse = Math.min(sObj.verses, parseInt(prof.currentTarget.currentVerse, 10) || 0);
                AppState.surahConfig.status = prof.currentTarget.status;
                recoveredNormal = true;
              }
            }
          }
        } catch (_) { }
        if (!recoveredNormal && p.surahConfig.status !== 'memorizing' && tot > 0 && cur >= tot) {
          if (!isReadyForConsolidationStatus(p.surahConfig.status) && p.surahConfig.status !== 'consolidation_completed' && p.surahConfig.status !== 'consolidated') {
            AppState.surahConfig.status = 'ready_for_consolidation';
          }
          if (!localStorage.getItem('seraj_active_tathbeet_surah') && localStorage.getItem('seraj_tathbeet_cleared') !== 'true') {
            localStorage.setItem('seraj_active_tathbeet_surah', AppState.surahConfig.name);
          }
        }
      }
      try {
        if (!AppState.surahConfig.surahMemorizedDate) {
          const lsMem = localStorage.getItem('seraj_surah_memorized_date');
          if (lsMem) AppState.surahConfig.surahMemorizedDate = lsMem;
        }
        if (!AppState.surahConfig.consolidationCompletedDate) {
          const lsConsDate = localStorage.getItem('seraj_consolidation_completed_date');
          if (lsConsDate) AppState.surahConfig.consolidationCompletedDate = lsConsDate;
        }
        if (!AppState.surahConfig.consolidationCompletedSurah) {
          const lsConsSurah = localStorage.getItem('seraj_consolidation_completed_surah');
          if (lsConsSurah) AppState.surahConfig.consolidationCompletedSurah = lsConsSurah;
        }
      } catch (_) { }
    }

    if (Array.isArray(p.tenDaySchedule) && p.tenDaySchedule.length > 0) {
      AppState.tenDaySchedule = p.tenDaySchedule;
    }

    if (p.weeklySchedule) {
      AppState.weeklySchedule = Object.assign(JSON.parse(JSON.stringify(DEFAULT_WEEKLY_SCHEDULE)), p.weeklySchedule);
      DAY_KEYS.forEach(k => {
        const item = AppState.weeklySchedule[k];
        if (item) {
          if (item.note && LEGACY_DEFAULT_NOTES.includes(item.note.trim()) && !item.customTask) {
            item.note = '';
            item.customTask = '';
          } else if (item.customTask === undefined && item.note) {
            item.customTask = item.note;
          }
        }
      });
    }
    if (p.dailyLogs) AppState.dailyLogs = p.dailyLogs;
    if (Array.isArray(p.completedSurahs)) AppState.completedSurahs = p.completedSurahs;
    if (p.urgentExamPlan) {
      AppState.urgentExamPlan = p.urgentExamPlan;
      if (AppState.urgentExamPlan && AppState.urgentExamPlan.surahs && AppState.urgentExamPlan.fromSurahId && AppState.urgentExamPlan.toSurahId) {
        const fromId = parseInt(AppState.urgentExamPlan.fromSurahId, 10);
        const toId = parseInt(AppState.urgentExamPlan.toSurahId, 10);
        Object.keys(AppState.urgentExamPlan.surahs).forEach(k => {
          const numId = parseInt(k, 10);
          if (numId < fromId || numId > toId) {
            delete AppState.urgentExamPlan.surahs[k];
          }
        });
      }
    }
    if (p.planConfig) AppState.planConfig = Object.assign(defaultPlanConfig(), p.planConfig);
    if (Array.isArray(p.customDailyTasks)) {
      saveCustomDailyTasksToStorage(p.customDailyTasks);
    }
    if (p.ayahBookmarks) AppState.ayahBookmarks = p.ayahBookmarks;
    if (Array.isArray(p.flaggedAyahs)) AppState.flaggedAyahs = p.flaggedAyahs;
    if (p.ayahNotes) AppState.ayahNotes = p.ayahNotes;
    if (p.ayahHighlights) AppState.ayahHighlights = p.ayahHighlights;
    if (p.pageNotes) AppState.pageNotes = p.pageNotes;
    if (p.wordHighlights) {
      AppState.wordHighlights = p.wordHighlights;
      if (window.refreshPolygonsDecoration) window.refreshPolygonsDecoration();
    }
    if (p.tathbeetState) {
      AppState.tathbeetState = p.tathbeetState;
      try {
        if (AppState.surahConfig) {
          if (p.tathbeetState.surahMemorizedDate && !AppState.surahConfig.surahMemorizedDate) {
            AppState.surahConfig.surahMemorizedDate = p.tathbeetState.surahMemorizedDate;
          }
          if (p.tathbeetState.consolidationCompletedDate && !AppState.surahConfig.consolidationCompletedDate) {
            AppState.surahConfig.consolidationCompletedDate = p.tathbeetState.consolidationCompletedDate;
          }
          if (p.tathbeetState.consolidationCompletedSurah && !AppState.surahConfig.consolidationCompletedSurah) {
            AppState.surahConfig.consolidationCompletedSurah = p.tathbeetState.consolidationCompletedSurah;
          }
        }
        syncPhaseLocalStorage(
          AppState.surahConfig && AppState.surahConfig.name,
          (AppState.surahConfig && AppState.surahConfig.surahMemorizedDate) || p.tathbeetState.surahMemorizedDate || '',
          (AppState.surahConfig && AppState.surahConfig.consolidationCompletedDate) || p.tathbeetState.consolidationCompletedDate || '',
          (AppState.surahConfig && AppState.surahConfig.consolidationCompletedSurah) || p.tathbeetState.consolidationCompletedSurah || ''
        );

        if (p.tathbeetState.isCleared && !(AppState.surahConfig && AppState.surahConfig.consolidationCompletedDate)) {
          localStorage.setItem('seraj_tathbeet_cleared', 'true');
          localStorage.removeItem('seraj_active_tathbeet_surah');
        } else if (p.tathbeetState.activeSurah) {
          localStorage.removeItem('seraj_tathbeet_cleared');
          localStorage.setItem('seraj_active_tathbeet_surah', p.tathbeetState.activeSurah);
        }

        const fInput = document.getElementById('quarterFromDate');
        const tInput = document.getElementById('quarterToDate');
        if (fInput && p.tathbeetState.startDate) fInput.value = p.tathbeetState.startDate;
        if (tInput && p.tathbeetState.endDate) tInput.value = p.tathbeetState.endDate;

        if (p.tathbeetState.quartersProgress && typeof p.tathbeetState.quartersProgress === 'object') {
          Object.keys(p.tathbeetState.quartersProgress).forEach(subKey => {
            const prog = p.tathbeetState.quartersProgress[subKey];
            if (prog) {
              localStorage.setItem('quarter_progress_' + subKey, JSON.stringify(prog));
            }
          });
        }
      } catch (_) { }
    }

    if (typeof p.isConsolidationMode === 'boolean') {
      AppState.isConsolidationMode = p.isConsolidationMode;
    } else if (p.tathbeetState && typeof p.tathbeetState.isConsolidationMode === 'boolean') {
      AppState.isConsolidationMode = p.tathbeetState.isConsolidationMode;
    } else {
      try { AppState.isConsolidationMode = (localStorage.getItem('seraj_tathbeet_mode') === 'true'); } catch (_) { AppState.isConsolidationMode = false; }
    }
    try {
      if (AppState.isConsolidationMode) localStorage.setItem('seraj_tathbeet_mode', 'true');
      else localStorage.removeItem('seraj_tathbeet_mode');
    } catch (_) { }

    if (p.userProfile && typeof p.userProfile === 'object') {
      try {
        localStorage.setItem('tibyan_user_profile', JSON.stringify(p.userProfile));
        if (window.quranStorage && window.quranStorage.uid) {
          localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(p.userProfile));
        }
      } catch (_) { }
    }

    if (p.lastMushafPage && p.lastMushafPage >= 1 && p.lastMushafPage <= 604) {
      localStorage.setItem('tibyan_mushaf_page', p.lastMushafPage);
    }

    // Sync array length with AppState.totalCycleDays if needed
    const targetDays = getCycleDaysCount();
    if (!AppState.tenDaySchedule || AppState.tenDaySchedule.length !== targetDays) {
      updateCycleDaysCount(targetDays, false);
    }

    // تنظيف الجدول المحفوظ تلقائياً على الإقلاع إذا احتوى على السورة الجارية غير المكتملة
    try {
      const targetCheck = typeof getTargetSurahCompletionState === 'function' ? getTargetSurahCompletionState(null) : null;
      if (targetCheck && !targetCheck.isCompleted && targetCheck.surahObj && Array.isArray(AppState.tenDaySchedule)) {
        const incName = targetCheck.surahObj.name;
        const leaksIncomplete = AppState.tenDaySchedule.some(row =>
          row && (
            (row.surahs && row.surahs.includes(incName)) ||
            (row.distantReview && row.distantReview.includes(incName)) ||
            (row.singleReview && row.singleReview.includes(incName))
          )
        );
        if (leaksIncomplete && typeof refreshDynamicReviewPlanFromAppState === 'function') {
          refreshDynamicReviewPlanFromAppState();
        }
      }
    } catch (_) { }

    if (typeof checkAutoDayTransitions === 'function') {
      checkAutoDayTransitions(AppState.selectedDate);
    }
  }

  function ensureLog(l) {
    if (!l.missed) l.missed = { memo: false, consolidation: false, review: false };
    if (!Array.isArray(l.memorization)) l.memorization = [];
    if (!l.customTasks || typeof l.customTasks !== 'object') l.customTasks = {};
    if (!l.dailyTaskProgress || typeof l.dailyTaskProgress !== 'object') l.dailyTaskProgress = {};
    return l;
  }

  function routineFor(dateStr) {
    const key = DAY_KEYS[parseDate(dateStr).getDay()];
    return AppState.weeklySchedule[key] || DEFAULT_WEEKLY_SCHEDULE[key];
  }
  function activeKeys(r) {
    return MISSED_KEYS.filter(k => k === 'memo' ? r.hasNew : k === 'consolidation' ? r.hasConsolidation : (r.hasNearReview || r.hasDistantReview));
  }
  function missedText(dateStr, m) {
    const flagged = MISSED_KEYS.filter(k => m[k]);
    const act = activeKeys(routineFor(dateStr));
    if (flagged.length > 1 && act.length === flagged.length && act.every(k => m[k])) return 'الكل';
    return flagged.map(k => MISSED_LABELS[k]).join(' و ');
  }

  // تسجيل الآيات المحفوظة في سجل اليوم + كشف إتمام السورة
  function afterVersesAdded(added) {
    if (added > 0) {
      const log = getCurrentDailyLog();
      const end = parseInt(AppState.surahConfig.currentVerse), start = end - added + 1;
      const last = log.memorization[log.memorization.length - 1];
      if (last && last.surah === AppState.surahConfig.name && last.to === start - 1) last.to = end;
      else log.memorization.push({ surah: AppState.surahConfig.name, from: start, to: end });
    }
    syncCompletion();
  }

  function syncCompletion() {
    const c = AppState.surahConfig, tot = parseInt(c.totalVerses) || 0, cur = parseInt(c.currentVerse) || 0;
    const i = AppState.completedSurahs.findIndex(x => (typeof x === 'string' ? x : x && x.name) === c.name);
    const todayDateStr = getTodayDateString();
    let completionChanged = false;

    if (tot > 0 && cur >= tot) {
      if (!AppState.isConsolidationMode && !c.consolidationCompletedDate && c.status !== 'consolidation_completed') {
        if (!c.surahMemorizedDate) {
          c.surahMemorizedDate = todayDateStr;
          c.consolidationPausedManual = false;
          completionChanged = true;
        }
        if (c.status !== 'ready_for_consolidation') {
          c.status = 'ready_for_consolidation';
          completionChanged = true;
        }
      }
      if (i < 0) {
        AppState.completedSurahs.push({ name: c.name, totalVerses: tot, completedOn: AppState.selectedDate || todayDateStr });
        reportSurah = c.name;
        completionChanged = true;
        showToast(`كفو، ختمتِ حفظ سورة ${c.name} اليوم — وبنبدأ تثبيتها غيباً بكرة بإذن الله`);
      }
    } else {
      if (c.surahMemorizedDate || c.consolidationCompletedDate || c.consolidationPausedManual) {
        c.surahMemorizedDate = null;
        c.consolidationCompletedDate = null;
        c.consolidationCompletedSurah = null;
        c.consolidationPausedManual = false;
        completionChanged = true;
      }
      if (isReadyForConsolidationStatus(c.status) || c.status === 'consolidation_completed' || c.status === 'consolidated') {
        c.status = cur > 0 ? 'in_progress' : 'new';
        completionChanged = true;
      }
      if (i >= 0) {
        AppState.completedSurahs.splice(i, 1);
        completionChanged = true;
      }
    }

    syncPhaseLocalStorage(c.name, c.surahMemorizedDate || '', c.consolidationCompletedDate || '', c.consolidationCompletedSurah || '');

    try {
      const profStr = localStorage.getItem('tibyan_user_profile');
      if (profStr) {
        const prof = JSON.parse(profStr);
        if (prof && prof.currentTarget) {
          prof.currentTarget.currentVerse = cur;
          if (c.status) {
            prof.currentTarget.status = (c.status === 'ready_for_consolidation' || c.status === 'consolidation_completed') ? 'ready_for_tathbeet' : c.status;
          }
          prof.currentTarget.surahMemorizedDate = c.surahMemorizedDate || null;
          prof.currentTarget.consolidationCompletedDate = c.consolidationCompletedDate || null;
          localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
          if (window.quranStorage && window.quranStorage.uid) {
            localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
          }
        }
      }
    } catch (_) { }

    if (completionChanged && typeof refreshDynamicReviewPlanFromAppState === 'function') {
      refreshDynamicReviewPlanFromAppState();
    }
  }

  // ---------- عدم الإنجاز ----------
  function renderMissed(log) {
    const card = $('missedCard'); if (!card) return;
    if (AppState.isConsolidationMode) {
      card.style.display = 'none';
      return;
    }
    const routine = getSelectedDayRoutine(), act = activeKeys(routine), m = log.missed;
    card.style.display = act.length ? 'block' : 'none';
    document.querySelectorAll('#missedChips .missed-chip').forEach(chip => {
      const k = chip.dataset.missed;
      if (k === 'all') chip.classList.toggle('active', act.length > 0 && act.every(x => m[x]));
      else { chip.style.display = act.includes(k) ? '' : 'none'; chip.classList.toggle('active', !!m[k]); }
    });
    const map = { memo: 'sectionNewMemoCard', consolidation: 'sectionConsolidationCard', review: 'sectionPeriodicCard' };
    MISSED_KEYS.forEach(k => { const el = $(map[k]); if (el) el.classList.toggle('is-missed', !!m[k] && act.includes(k)); });
    const txt = missedText(AppState.selectedDate, m);
    const sum = $('missedSummary');
    if (sum) sum.textContent = txt ? `لم يُنجز: ${txt}` : 'لم يُسجَّل شيء لهذا اليوم';
    card.classList.toggle('has-missed', !!txt);
  }

  // ---------- التقارير الشهرية وتقارير السور ----------
  let reportSurah = null;
  let reportMonth = null;
  const ARABIC_MONTH_NAMES = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];

  const getCurrentYearMonth = () => getTodayDateString().slice(0, 7);

  function formatArabicMonthYear(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
    const [yStr, mStr] = ym.split('-');
    const mIdx = parseInt(mStr, 10) - 1;
    const mName = ARABIC_MONTH_NAMES[mIdx] || mStr;
    return `${mName} ${yStr}`;
  }

  function shiftYearMonth(ym, deltaMonths) {
    const [yStr, mStr] = ym.split('-');
    const d = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + deltaMonths, 1, 12, 0, 0);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function getUserProfileSnapshot() {
    if (AppState.userProfile && typeof AppState.userProfile === 'object') return AppState.userProfile;
    try {
      const uidKey = (window.quranStorage && window.quranStorage.uid) ? ('tibyan_user_profile_' + window.quranStorage.uid) : null;
      const raw = (uidKey && localStorage.getItem(uidKey)) || localStorage.getItem('tibyan_user_profile');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function getReportUserName() {
    try {
      const n = localStorage.getItem('tibyan_user_name');
      if (n && n.trim()) return n.trim();
    } catch (_) { }
    const prof = getUserProfileSnapshot();
    if (prof && prof.name && String(prof.name).trim()) return String(prof.name).trim();
    return 'طالب سراج';
  }

  function getAllQuarterProgressMap() {
    const map = new Map();
    if (AppState.tathbeetState && AppState.tathbeetState.quartersProgress && typeof AppState.tathbeetState.quartersProgress === 'object') {
      Object.entries(AppState.tathbeetState.quartersProgress).forEach(([subKey, val]) => {
        if (val && typeof val === 'object') map.set(subKey, val);
      });
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('quarter_progress_')) {
          const subKey = k.substring('quarter_progress_'.length);
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') map.set(subKey, parsed);
          }
        }
      }
    } catch (_) { }
    return map;
  }

  function getAvailableReportMonths() {
    const curYm = getCurrentYearMonth();
    const set = new Set([curYm, shiftYearMonth(curYm, -1), shiftYearMonth(curYm, -2)]);
    Object.keys(AppState.dailyLogs || {}).forEach(d => {
      if (/^\d{4}-\d{2}/.test(d)) set.add(d.slice(0, 7));
    });
    (AppState.completedSurahs || []).forEach(c => {
      if (c && c.completedOn && /^\d{4}-\d{2}/.test(c.completedOn)) set.add(c.completedOn.slice(0, 7));
    });
    getAllQuarterProgressMap().forEach(q => {
      if (q && q.completedOn && /^\d{4}-\d{2}/.test(q.completedOn)) set.add(q.completedOn.slice(0, 7));
    });
    return Array.from(set).filter(ym => ym <= curYm).sort().reverse();
  }

  function getFirstTrackingDate() {
    const candidates = [];
    Object.keys(AppState.dailyLogs || {}).forEach(d => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) candidates.push(d);
    });
    (AppState.completedSurahs || []).forEach(c => {
      if (c && c.completedOn && /^\d{4}-\d{2}-\d{2}$/.test(c.completedOn)) candidates.push(c.completedOn);
    });
    const prof = getUserProfileSnapshot();
    if (prof && prof.createdAt && /^\d{4}-\d{2}-\d{2}/.test(String(prof.createdAt))) {
      candidates.push(String(prof.createdAt).slice(0, 10));
    }
    if (!candidates.length) return getTodayDateString();
    candidates.sort();
    return candidates[0];
  }

  function getUserDailyReviewJuz() {
    const fromState = parseFloat(AppState.revisionDailyAmount);
    if (Number.isFinite(fromState) && fromState > 0) return fromState;
    const prof = getUserProfileSnapshot();
    const fromProf = prof && prof.schedule && parseFloat(prof.schedule.revisionDailyAmount || prof.schedule.dailyAmount);
    if (Number.isFinite(fromProf) && fromProf > 0) return fromProf;
    return 1;
  }

  function countMemorizedPagesFromEntries(entries) {
    if (!Array.isArray(entries) || !entries.length) return 0;
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    const map = (typeof QURAN_AYAH_PAGE_MAP !== 'undefined') ? QURAN_AYAH_PAGE_MAP : (window.QURAN_AYAH_PAGE_MAP || null);
    let totalPages = 0;

    entries.forEach(entry => {
      if (!entry) return;
      const from = parseInt(entry.from, 10) || 0;
      const to = parseInt(entry.to, 10) || 0;
      if (from <= 0 || to < from) return;
      const sObj = surahs.find(s => s.name === entry.surah);
      const surahId = sObj ? sObj.id : null;
      const pageEntries = (surahId && map && map[surahId]) ? map[surahId] : null;

      if (Array.isArray(pageEntries) && pageEntries.length > 0) {
        let prevEnd = 0;
        for (let i = 0; i < pageEntries.length; i++) {
          const endAyah = pageEntries[i][0];
          const pageStart = prevEnd + 1;
          prevEnd = endAyah;
          const cap = Math.max(1, endAyah - pageStart + 1);
          const ovStart = Math.max(from, pageStart);
          const ovEnd = Math.min(to, endAyah);
          if (ovEnd >= ovStart) {
            totalPages += (ovEnd - ovStart + 1) / cap;
          }
        }
      } else {
        totalPages += (to - from + 1) / 15;
      }
    });

    return Math.round(totalPages * 10) / 10;
  }

  function isRoutineRestDay(routine) {
    const mode = getRoutineDayMode(routine);
    return {
      isRest: mode === 'rest',
      isExam: mode === 'sard' || mode === 'test',
      isSard: mode === 'sard',
      isTest: mode === 'test'
    };
  }

  function hasAnyLogActivity(log) {
    if (!log) return false;
    if (log.memorization && log.memorization.length > 0) return true;
    if ((log.repetitionCounter || 0) > 0) return true;
    if ((log.prevPagesCounter || 0) > 0) return true;
    if ((log.listeningChecks || []).some(Boolean)) return true;
    if ((log.audioRecordingChecks || []).some(Boolean)) return true;
    if ((log.friendRecitationChecks || []).some(Boolean)) return true;
    if (log.nearReviewCheck || log.distantReviewCheck || log.prevPagesCheck || log.lastTenPagesCheck) return true;
    if (log.weeklyExamCheck || log.weeklyMemoExamCheck || log.weeklyReviewExamCheck || log.weeklyTestCheck) return true;
    if (log.dailyTaskProgress && Object.values(log.dailyTaskProgress).some(v => (parseInt(v, 10) || 0) > 0)) return true;
    if (log.customTasks && Object.values(log.customTasks).some(Boolean)) return true;
    return false;
  }

  function formatDateISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatArPlural(n, zeroWord, oneWord, twoWord, fewWord, manyWord) {
    const num = Math.abs(parseFloat(n) || 0);
    if (num === 0) return `0 ${zeroWord}`;
    if (num === 1) return `1 ${oneWord}`;
    if (num === 2) return `2 ${twoWord}`;
    if (Number.isInteger(num) && num >= 3 && num <= 10) return `${num} ${fewWord}`;
    return `${n} ${manyWord}`;
  }

  function getExactAyahPage(surahId, ayahNum) {
    if (typeof window.getAyahPageNumber === 'function') {
      const p = window.getAyahPageNumber(surahId, ayahNum);
      if (p) return p;
    }
    const sId = parseInt(surahId, 10);
    const aNum = parseInt(ayahNum, 10);
    const map = (typeof QURAN_AYAH_PAGE_MAP !== 'undefined') ? QURAN_AYAH_PAGE_MAP : (window.QURAN_AYAH_PAGE_MAP || null);
    if (map && map[sId]) {
      const pages = map[sId];
      for (let i = 0; i < pages.length; i++) {
        if (aNum <= pages[i][0]) return pages[i][1];
      }
      if (pages.length) return pages[pages.length - 1][1];
    }
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    const sObj = surahs.find(s => s.id === sId);
    return (sObj && sObj.startPage) || 1;
  }

  function getJuzPageSpan(minJ, maxJ) {
    const juzList = (typeof JUZ_DATA !== 'undefined' && Array.isArray(JUZ_DATA))
      ? JUZ_DATA
      : (window.JUZ_DATA || []);
    const sEntry = juzList.find(j => j.juz === minJ);
    const nEntry = juzList.find(j => j.juz === maxJ + 1);
    return {
      startPage: sEntry ? sEntry.startPage : 1,
      endPage: nEntry ? (nEntry.startPage - 1) : 604
    };
  }

  function getUserTotalMemorizedJuz() {
    const prof = getUserProfileSnapshot();
    if (prof && prof.memorization && typeof window.computeCompletedJuzAndMeta === 'function') {
      const meta = window.computeCompletedJuzAndMeta(prof);
      if (meta && meta.totalJuz > 0) return meta.totalJuz;
    }
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    if (prof && prof.memorization) {
      const mem = prof.memorization;
      if (mem.type === 'khatim') return 30;
      if (mem.type === 'juz') return Math.max(0.5, parseFloat(mem.value) || 20);
      if (mem.type === 'juz_range' && mem.value) {
        const f = parseInt(mem.value.from, 10) || 1;
        const t = parseInt(mem.value.to, 10) || 30;
        return Math.max(1, Math.abs(t - f) + 1);
      }
      if (mem.type === 'surah_range' && mem.value && surahs.length) {
        const f = Math.min(parseInt(mem.value.from, 10) || 1, parseInt(mem.value.to, 10) || 114);
        const t = Math.max(parseInt(mem.value.from, 10) || 1, parseInt(mem.value.to, 10) || 114);
        const sStart = surahs.find(s => s.id === f) || { startPage: 1 };
        const sEnd = surahs.find(s => s.id === t) || { endPage: 604 };
        const pages = Math.max(1, Math.abs((sEnd.endPage || 604) - (sStart.startPage || 1)) + 1);
        return Math.max(0.5, Math.round((pages / 20) * 10) / 10);
      }
      if (mem.type === 'none' || mem.type === 'beginner') {
        const doneCount = (AppState.completedSurahs || []).length;
        return doneCount > 0 ? Math.max(0.5, Math.round((doneCount / 4) * 10) / 10) : 0;
      }
    }
    const dailyJuz = getUserDailyReviewJuz();
    return Math.max(1, Math.round(getCycleDaysCount() * dailyJuz * 10) / 10);
  }

  function formatShortArabicDayMonth(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return '';
    try {
      return parseDate(dateStr.slice(0, 10)).toLocaleDateString('ar-u-nu-latn', { day: 'numeric', month: 'long' });
    } catch (_) {
      return dateStr.slice(0, 10);
    }
  }

  // استخراج السور التي خُتم حفظها بالكامل داخل الشهر المحدد فقط (YYYY-MM)
  function getMonthlyCompletedSurahs(targetYm) {
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    const ymPrefix = `${targetYm}-`;
    const completedMap = new Map();

    const addCompleted = (sObjOrName, completedOn) => {
      if (!sObjOrName || !completedOn || !String(completedOn).startsWith(ymPrefix)) return;
      const isObj = typeof sObjOrName === 'object';
      const sName = isObj ? sObjOrName.name : String(sObjOrName);
      const cleanName = sName.replace(/^سورة\s+/, '').trim();
      const sObj = (isObj && sObjOrName.id) ? sObjOrName : surahs.find(s => s.name === cleanName);
      const key = sObj ? sObj.id : cleanName;
      if (!completedMap.has(key)) {
        completedMap.set(key, {
          id: sObj ? sObj.id : 999,
          name: sObj ? sObj.name : cleanName,
          completedOn: String(completedOn).slice(0, 10),
          completedOnLabel: formatShortArabicDayMonth(String(completedOn).slice(0, 10))
        });
      }
    };

    // 1. السور المؤرخ إتمامها ضمن الشهر المختار في completedSurahs
    (AppState.completedSurahs || []).forEach(c => {
      if (c && typeof c === 'object' && c.name && c.completedOn && String(c.completedOn).startsWith(ymPrefix)) {
        addCompleted(c.name, c.completedOn);
      }
    });

    // 2. التحقق من وصول سورة لآخر آية ضمن السجلات اليومية لهذا الشهر تحديداً
    allLogs().forEach(([dateStr, l]) => {
      if (!dateStr || !dateStr.startsWith(ymPrefix)) return;
      (l.memorization || []).forEach(e => {
        if (!e || !e.surah) return;
        const clean = String(e.surah).replace(/^سورة\s+/, '').trim();
        const sObj = surahs.find(s => s.name === clean);
        const toV = parseInt(e.to, 10) || 0;
        if (sObj && sObj.verses > 0 && toV >= sObj.verses) {
          addCompleted(sObj, dateStr);
        }
      });
    });

    const list = Array.from(completedMap.values()).sort((a, b) => (a.completedOn.localeCompare(b.completedOn) || a.id - b.id));
    const byName = new Map(list.map(s => [s.name, s]));
    return { list, byName };
  }

  // استخراج مواضع الحفظ الجاري المسجلة داخل الشهر المحدد فقط (YYYY-MM)
  function getMonthlyInProgressRanges(targetYm, completedThisMonthByName) {
    const surahs = (typeof QURAN_SURAHS !== 'undefined' && Array.isArray(QURAN_SURAHS))
      ? QURAN_SURAHS
      : (window.QURAN_SURAHS || []);
    const ymPrefix = `${targetYm}-`;
    const ranges = new Map();

    allLogs().forEach(([dateStr, l]) => {
      if (!dateStr || !dateStr.startsWith(ymPrefix)) return;
      (l.memorization || []).forEach(e => {
        if (!e || !e.surah) return;
        const clean = String(e.surah).replace(/^سورة\s+/, '').trim();
        if (completedThisMonthByName && completedThisMonthByName.has(clean)) return;
        const fromV = Math.max(1, parseInt(e.from, 10) || 1);
        const toV = Math.max(fromV, parseInt(e.to, 10) || fromV);
        const cur = ranges.get(clean);
        if (!cur) {
          ranges.set(clean, { surahName: clean, minFrom: fromV, maxTo: toV });
        } else {
          cur.minFrom = Math.min(cur.minFrom, fromV);
          cur.maxTo = Math.max(cur.maxTo, toV);
        }
      });
    });

    // إذا كان الشهر هو الشهر الحالي وبدأ المستخدم التتبع فيه بسورة جارية محددة من الإعدادات دون سجل منفصل في اليوميات
    const currentYm = getCurrentYearMonth();
    const firstTrack = getFirstTrackingDate();
    if (targetYm === currentYm && AppState.surahConfig && AppState.surahConfig.name) {
      const cleanCur = String(AppState.surahConfig.name).replace(/^سورة\s+/, '').trim();
      const curVerse = parseInt(AppState.surahConfig.currentVerse, 10) || 0;
      const totVerse = parseInt(AppState.surahConfig.totalVerses, 10) || 0;
      const trackedStartedThisMonth = firstTrack && firstTrack.startsWith(ymPrefix);
      if (trackedStartedThisMonth && curVerse > 0 && (!totVerse || curVerse < totVerse) && !(completedThisMonthByName && completedThisMonthByName.has(cleanCur))) {
        const existing = ranges.get(cleanCur);
        if (!existing && ranges.size === 0) {
          ranges.set(cleanCur, { surahName: cleanCur, minFrom: 1, maxTo: curVerse });
        } else if (existing) {
          existing.maxTo = Math.max(existing.maxTo, curVerse);
        }
      }
    }

    const result = [];
    ranges.forEach(item => {
      const sObj = surahs.find(s => s.name === item.surahName);
      if (sObj && item.minFrom <= 1 && item.maxTo >= sObj.verses) return;
      const surahId = sObj ? sObj.id : 1;
      const startPage = getExactAyahPage(surahId, item.minFrom);
      const endPage = getExactAyahPage(surahId, item.maxTo);
      result.push({
        surahId,
        surahName: sObj ? sObj.name : item.surahName,
        minFrom: item.minFrom,
        maxTo: item.maxTo,
        startPage: Math.min(startPage, endPage),
        endPage: Math.max(startPage, endPage)
      });
    });

    return result.sort((a, b) => a.surahId - b.surahId);
  }

  function evaluateDayStats(dateStr, dailyJuz, isSingleMode, consTarget) {
    const rawLog = AppState.dailyLogs && AppState.dailyLogs[dateStr];
    const log = rawLog ? ensureLog(rawLog) : null;
    const routine = getRoutineForDate(dateStr);
    const { isRest, isExam, isSard, isTest } = isRoutineRestDay(routine);
    const accomplishedParts = [];

    let memoVerses = 0;
    const memoEntries = [];
    let dayReviewJuz = 0;
    let didCons = false;

    if (log) {
      const dayEntries = Array.isArray(log.memorization) ? log.memorization : [];
      memoVerses = dayEntries.reduce((a, e) => a + Math.max(0, (e.to - e.from + 1)), 0);
      if (memoVerses > 0) {
        dayEntries.forEach(e => memoEntries.push(e));
        const summaryStr = dayEntries.map(e => `${e.surah} (${e.from === e.to ? e.from : `${e.from}-${e.to}`})`).join('، ');
        accomplishedParts.push(`حفظ ${summaryStr}`);
      }
      if ((log.repetitionCounter || 0) > 0) {
        accomplishedParts.push(`تكرار ${log.repetitionCounter}`);
      }

      const consTasksDone = getCustomDailyTasks('consolidation').some(t => getDailyTaskProgress(log, t) >= Math.max(1, t.count));
      didCons = !!(consTasksDone || log.prevPagesCheck || (log.prevPagesCounter || 0) >= consTarget || log.lastTenPagesCheck);
      if (didCons) accomplishedParts.push('تثبيت');

      if (isSingleMode) {
        if (log.nearReviewCheck || log.distantReviewCheck) {
          dayReviewJuz += dailyJuz;
          accomplishedParts.push('مراجعة يومية');
        }
      } else {
        if (log.nearReviewCheck) {
          dayReviewJuz += dailyJuz * 0.5;
          accomplishedParts.push('مراجعة قريبة');
        }
        if (log.distantReviewCheck) {
          dayReviewJuz += dailyJuz * 0.5;
          accomplishedParts.push('مراجعة بعيدة');
        }
      }
      if (isSard && (log.weeklyReviewExamCheck || log.weeklyExamCheck)) {
        dayReviewJuz += dailyJuz;
      }
      if (isSard && (log.weeklyMemoExamCheck || log.weeklyReviewExamCheck || log.weeklyExamCheck)) {
        accomplishedParts.push('سرد أسبوعي');
      }
      if (isTest && (log.weeklyTestCheck || log.weeklyExamCheck)) {
        accomplishedParts.push('اختبار أسبوعي');
      }
      if (log.customTasks) {
        const doneCustom = Object.keys(log.customTasks).filter(k => log.customTasks[k]);
        if (doneCustom.length > 0) accomplishedParts.push(doneCustom.join('، '));
      }
      if (hasMissed(log)) {
        const mTxt = missedText(dateStr, log.missed);
        if (mTxt) accomplishedParts.push(`لم يُنجز: ${mTxt}`);
      }
    }

    let statusKey = 'absent';
    let statusLabel = 'غياب';

    if (isRest) {
      statusKey = 'rest';
      statusLabel = 'إجازة';
      if (!accomplishedParts.length) accomplishedParts.push('إجازة أسبوعية');
    } else {
      const progress = log ? calculateDailyProgress(log, dateStr) : { completed: 0, total: 0, percent: 0 };
      const missedAny = hasMissed(log);
      const anyDone = hasAnyLogActivity(log);

      if (log && !missedAny && ((progress.total > 0 && progress.percent >= 100) || (progress.total === 0 && anyDone))) {
        statusKey = 'done';
        statusLabel = 'مكتمل';
      } else if (log && anyDone && (progress.percent > 0 || memoVerses > 0)) {
        statusKey = 'partial';
        statusLabel = 'مكتمل جزئياً';
      } else {
        statusKey = 'absent';
        statusLabel = 'غياب';
        if (!accomplishedParts.length) accomplishedParts.push('لم يُنجز الورد');
      }
    }

    return {
      log,
      isRest,
      memoVerses,
      memoEntries,
      dayReviewJuz,
      didCons,
      statusKey,
      statusLabel,
      accomplishedText: accomplishedParts.join(' • ')
    };
  }

  function buildMonthlyReportData(ym) {
    const targetYm = ym || getCurrentYearMonth();
    const todayStr = getTodayDateString();
    const currentYm = todayStr.slice(0, 7);
    const [yStr, mStr] = targetYm.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const lastDayToEval = targetYm < currentYm ? daysInMonth : (targetYm === currentYm ? parseInt(todayStr.slice(8, 10), 10) : 0);
    const firstTrackDate = getFirstTrackingDate();
    const dailyJuz = getUserDailyReviewJuz();
    const plan = AppState.planConfig || defaultPlanConfig();
    const consTarget = (plan.consolidation && plan.consolidation.target) || 5;
    const isSingleMode = AppState.reviewSystemMode === 'single';

    let memoVerses = 0;
    let memoDays = 0;
    let requiredWorkDays = 0;
    let completedDays = 0;
    let partialDays = 0;
    let absentDays = 0;
    let restDays = 0;
    let reviewedJuz = 0;
    let reviewDays = 0;
    const memoEntries = [];

    for (let d = 1; d <= lastDayToEval; d++) {
      const dateStr = `${targetYm}-${String(d).padStart(2, '0')}`;
      const rawLog = AppState.dailyLogs && AppState.dailyLogs[dateStr];
      if (!rawLog && dateStr < firstTrackDate) continue;

      const dayStats = evaluateDayStats(dateStr, dailyJuz, isSingleMode, consTarget);
      if (dayStats.memoVerses > 0) {
        memoVerses += dayStats.memoVerses;
        memoDays++;
        dayStats.memoEntries.forEach(e => memoEntries.push(e));
      }
      if (dayStats.dayReviewJuz > 0) {
        reviewedJuz += dayStats.dayReviewJuz;
        reviewDays++;
      }

      if (dayStats.statusKey === 'rest') {
        restDays++;
      } else {
        requiredWorkDays++;
        if (dayStats.statusKey === 'done') completedDays++;
        else if (dayStats.statusKey === 'partial') partialDays++;
        else absentDays++;
      }
    }

    const memoPages = countMemorizedPagesFromEntries(memoEntries);
    const roundedReviewedJuz = Math.round(reviewedJuz * 10) / 10;
    const totalCycleJuz = getUserTotalMemorizedJuz();
    const reviewCycles = totalCycleJuz > 0 ? Math.floor((roundedReviewedJuz + 1e-6) / totalCycleJuz) : 0;

    const completedInfo = getMonthlyCompletedSurahs(targetYm);
    const inProgressRanges = getMonthlyInProgressRanges(targetYm, completedInfo.byName);

    return {
      ym: targetYm,
      monthLabel: formatArabicMonthYear(targetYm),
      userName: getReportUserName(),
      reviewCycles,
      reviewedJuz: roundedReviewedJuz,
      reviewDays,
      totalCycleJuz,
      completedSurahsList: completedInfo.list,
      completedSurahsCount: completedInfo.list.length,
      inProgressRanges,
      memoPages,
      memoVerses,
      memoDays,
      requiredWorkDays,
      completedDays,
      partialDays,
      absentDays,
      restDays
    };
  }

  function buildHeatmapData(ym) {
    const targetYm = ym || getCurrentYearMonth();
    const todayStr = getTodayDateString();
    const currentYm = todayStr.slice(0, 7);
    const [yStr, mStr] = targetYm.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const monthDays = new Date(year, month, 0).getDate();
    const anchorEndStr = (targetYm === currentYm)
      ? todayStr
      : (targetYm < currentYm ? `${targetYm}-${String(monthDays).padStart(2, '0')}` : todayStr);

    const endObj = parseDate(anchorEndStr);
    const satOffset = (endObj.getDay() + 1) % 7; // السبت=0 ... الجمعة=6
    const gridEnd = new Date(endObj.getTime());
    gridEnd.setDate(gridEnd.getDate() + (6 - satOffset));

    const NUM_WEEKS = 16;
    const gridStart = new Date(gridEnd.getTime());
    gridStart.setDate(gridStart.getDate() - (NUM_WEEKS * 7 - 1));

    const firstTrackDate = getFirstTrackingDate();
    const dailyJuz = getUserDailyReviewJuz();
    const plan = AppState.planConfig || defaultPlanConfig();
    const consTarget = (plan.consolidation && plan.consolidation.target) || 5;
    const isSingleMode = AppState.reviewSystemMode === 'single';

    const weeks = [];
    let lastMonthTag = '';

    for (let w = 0; w < NUM_WEEKS; w++) {
      const days = [];
      let monthTag = '';

      for (let r = 0; r < 7; r++) {
        const curDate = new Date(gridStart.getTime());
        curDate.setDate(curDate.getDate() + w * 7 + r);
        const dateStr = formatDateISO(curDate);
        const mName = ARABIC_MONTH_NAMES[curDate.getMonth()];
        if (curDate.getDate() === 1 || (w === 0 && r === 0)) {
          if (mName !== lastMonthTag) {
            monthTag = mName;
            lastMonthTag = mName;
          }
        }

        let cellState = 'empty';
        let tip = `${fmtDate(dateStr)} — فارغ`;

        if (dateStr > todayStr) {
          cellState = 'empty';
          tip = `${fmtDate(dateStr)} — يوم قادم`;
        } else {
          const hasRaw = !!(AppState.dailyLogs && AppState.dailyLogs[dateStr]);
          if (!hasRaw && dateStr < firstTrackDate) {
            cellState = 'empty';
            tip = `${fmtDate(dateStr)} — لا يوجد سجل`;
          } else {
            const st = evaluateDayStats(dateStr, dailyJuz, isSingleMode, consTarget);
            if (st.statusKey === 'done') {
              cellState = 'complete';
              tip = `${fmtDate(dateStr)} — مكتمل: ${st.accomplishedText || 'تم إنجاز الورد'}`;
            } else if (st.statusKey === 'partial') {
              cellState = 'partial';
              tip = `${fmtDate(dateStr)} — مكتمل جزئياً: ${st.accomplishedText || 'إنجاز جزئي'}`;
            } else if (st.statusKey === 'rest') {
              cellState = 'empty';
              tip = `${fmtDate(dateStr)} — ${st.accomplishedText || 'إجازة أسبوعية'}`;
            } else {
              cellState = 'empty';
              tip = `${fmtDate(dateStr)} — لم يُنجز الورد`;
            }
          }
        }

        days.push({ dateStr, cellState, tip });
      }
      weeks.push({ monthTag, days });
    }

    return weeks;
  }

  const allLogs = () => Object.keys(AppState.dailyLogs).sort().map(d => [d, ensureLog(AppState.dailyLogs[d])]);

  function renderReports() {
    const overview = $('reportOverview'); if (!overview) return;

    const months = getAvailableReportMonths();
    const curYm = getCurrentYearMonth();
    if (!reportMonth || !months.includes(reportMonth)) reportMonth = months[0] || curYm;

    const monthSel = $('reportMonthSelect');
    if (monthSel) {
      monthSel.innerHTML = months.map(ym => `<option value="${esc(ym)}">${esc(formatArabicMonthYear(ym))}</option>`).join('');
      monthSel.value = reportMonth;
    }

    const monthly = buildMonthlyReportData(reportMonth);
    const statCard = (valText, labelText) => `
      <div class="report-stat">
        <div class="report-stat-val">${esc(valText)}</div>
        <div class="report-stat-label">${esc(labelText)}</div>
      </div>`;

    const cyclesVal = formatArPlural(monthly.reviewCycles, 'دورات', 'دورة', 'دورتان', 'دورات', 'دورة');
    const surahsVal = formatArPlural(monthly.completedSurahsCount, 'سورة', 'سورة', 'سورتان', 'سور', 'سورة');
    const pagesVal = `${monthly.memoPages} صفحة`;
    const absentVal = formatArPlural(monthly.absentDays, 'أيام', 'يوم', 'يومان', 'أيام', 'يوماً');

    overview.innerHTML =
      statCard(cyclesVal, 'دورات المراجعة') +
      statCard(surahsVal, 'السور المحفوظة') +
      statCard(pagesVal, 'الصفحات المحفوظة') +
      statCard(absentVal, 'أيام الغياب');

    const detailsWrap = $('reportMonthlyDetails');
      if (detailsWrap) {
      const pillsHtml = monthly.completedSurahsList.length > 0
        ? `<div class="report-completed-pills">${monthly.completedSurahsList.map(s => `
            <span class="report-completed-pill">
              <span>سورة ${esc(s.name)}</span>
              ${s.completedOnLabel ? `<span class="pill-date">• ${esc(s.completedOnLabel)}</span>` : ''}
            </span>`).join('')}</div>`
        : `<div class="report-empty-note">باقي ما سجّلت إنجاز هذا الشهر، ابدأ اليوم</div>`;

      const inProgressHtml = monthly.inProgressRanges.length > 0
        ? `<div class="report-inprogress-list">${monthly.inProgressRanges.map(item => {
          const ayahPart = item.minFrom === item.maxTo ? `آية ${item.minFrom}` : `من آية ${item.minFrom} إلى آية ${item.maxTo}`;
          const pagePart = item.startPage === item.endPage ? `ص ${item.startPage}` : `ص ${item.startPage} إلى ص ${item.endPage}`;
          return `<div class="report-inprogress-item"><strong>سورة ${esc(item.surahName)}:</strong> ${ayahPart} — ${pagePart}</div>`;
        }).join('')}</div>`
        : `<div class="report-empty-note">باقي ما سجّلت حفظ جاري هذا الشهر</div>`;

      detailsWrap.innerHTML = `
        <section class="official-section-card report-details-card">
          <h4 class="report-details-subtitle">السور المختومة هذا الشهر (${monthly.completedSurahsCount})</h4>
          ${pillsHtml}
        </section>
        <section class="official-section-card report-details-card">
          <h4 class="report-details-subtitle">الحفظ الجاري خلال هذا الشهر</h4>
          ${inProgressHtml}
        </section>`;
    }

    // شبكة الأيام الحرارية (السبت -> الجمعة)
    const heatmapWrap = $('reportHeatmapContainer');
    const tooltipEl = $('heatmapTooltip');
    if (heatmapWrap) {
      const weeks = buildHeatmapData(reportMonth);
      const dayLabels = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

      const daysColHtml = dayLabels.map(l => `<div class="heatmap-day-label">${l}</div>`).join('');
      const monthsRowHtml = weeks.map(w => `<div class="heatmap-month-tag">${esc(w.monthTag)}</div>`).join('');
      const cellsHtml = weeks.map(w =>
        w.days.map(d =>
          `<div class="heatmap-cell is-${d.cellState}" role="button" tabindex="0" data-date="${esc(d.dateStr)}" data-tip="${esc(d.tip)}" title="${esc(d.tip)}" aria-label="${esc(d.tip)}"></div>`
        ).join('')
      ).join('');

      heatmapWrap.innerHTML = `
        <div class="heatmap-layout">
          <div class="heatmap-days-col">${daysColHtml}</div>
          <div class="heatmap-scroll-wrap" dir="ltr">
            <div class="heatmap-months-row">${monthsRowHtml}</div>
            <div class="heatmap-grid">${cellsHtml}</div>
          </div>
        </div>`;

      const scroller = heatmapWrap.querySelector('.heatmap-scroll-wrap');
      if (scroller) {
        requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });
      }

      const showTipForCell = (cell, markSelected) => {
        if (!cell) return;
        const tip = cell.getAttribute('data-tip');
        if (tooltipEl && tip) tooltipEl.textContent = tip;
        if (markSelected) {
          heatmapWrap.querySelectorAll('.heatmap-cell.is-selected').forEach(c => c.classList.remove('is-selected'));
          cell.classList.add('is-selected');
        }
      };

      const gridEl = heatmapWrap.querySelector('.heatmap-grid');
      if (gridEl) {
        gridEl.addEventListener('mouseover', (e) => {
          const cell = e.target.closest('.heatmap-cell');
          if (cell) showTipForCell(cell, false);
        });
        gridEl.addEventListener('click', (e) => {
          const cell = e.target.closest('.heatmap-cell');
          if (cell) showTipForCell(cell, true);
        });
        gridEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            const cell = e.target.closest('.heatmap-cell');
            if (cell) {
              e.preventDefault();
              showTipForCell(cell, true);
            }
          }
        });
      }
      if (tooltipEl) {
        tooltipEl.textContent = 'مرّر أو انقر على أي مربع لعرض تفاصيل اليوم';
      }
    }

    if ($('missedLogCount')) $('missedLogCount').textContent = '0 يوم';
    if ($('missedLogList')) $('missedLogList').innerHTML = '';
  }

  function renderFocusedReportPrintableHTML(monthly) {
    const exportDateStr = new Date().toLocaleDateString('ar-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
    const cyclesText = formatArPlural(monthly.reviewCycles, 'دورات', 'دورة', 'دورتان', 'دورات', 'دورة');
    const surahsCountText = formatArPlural(monthly.completedSurahsCount, 'سورة', 'سورة', 'سورتان', 'سور', 'سورة');
    const absentText = formatArPlural(monthly.absentDays, 'أيام', 'يوم', 'يومان', 'أيام', 'يوماً');

    // 2. قائمة السور التي تم ختم حفظها هذا الشهر (شارات أفقية مدمجة)
    let completedSurahsHtml = '';
    if (monthly.completedSurahsList.length > 0) {
      completedSurahsHtml = `
        <div style="display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;">
          ${monthly.completedSurahsList.map(s => `
            <span style="display:inline-flex;align-items:center;gap:6px;padding:5px 11px;background:#f0fdf9;border:1px solid #a7f3d0;border-radius:999px;font-size:11.5px;color:#0f3d2e;font-weight:300;">
              <span>سورة ${esc(s.name)}</span>
              ${s.completedOnLabel ? `<span style="color:#047857;font-size:10.5px;font-weight:300;">• ${esc(s.completedOnLabel)}</span>` : ''}
            </span>`).join('')}
        </div>`;
    } else {
      completedSurahsHtml = `<div style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:11.5px;color:#64748b;">لا توجد سور مكتملة بالكامل خلال هذا الشهر</div>`;
    }

    // 3. تفاصيل مواضع الحفظ الجاري خلال هذا الشهر (من آية/صفحة إلى آية/صفحة)
    let inProgressHtml = '';
    if (monthly.inProgressRanges.length > 0) {
      inProgressHtml = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${monthly.inProgressRanges.map(item => {
        const ayahStr = item.minFrom === item.maxTo
          ? `آية <strong>${item.minFrom}</strong>`
          : `من آية <strong>${item.minFrom}</strong> إلى آية <strong>${item.maxTo}</strong>`;
        const pageStr = item.startPage === item.endPage
          ? `ص <strong>${item.startPage}</strong>`
          : `ص <strong>${item.startPage}</strong> إلى ص <strong>${item.endPage}</strong>`;
        return `
              <div style="padding:9px 12px;background:#fffbeb;border:1px solid #fde68a;border-right:4px solid #d97706;border-radius:6px;font-size:12px;color:#0f172a;">
                <strong style="color:#92400e;">سورة ${esc(item.surahName)}:</strong>
                ${ayahStr} — ${pageStr}
              </div>`;
      }).join('')}
        </div>`;
    } else {
      inProgressHtml = `<div style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:11.5px;color:#64748b;">باقي ما سجّلت حفظ جاري هذا الشهر</div>`;
    }

    return `
      <div style="font-family:'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif;direction:rtl;color:#0f172a;line-height:1.6;background:#ffffff;">
        <!-- 1. ترويسة التقرير -->
        <div style="border-bottom:3px solid #0f3d2e;padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
          <div>
            <h1 style="color:#0f3d2e;font-size:19px;font-weight:400;margin:0 0 5px 0;">سراج | تقرير الحفظ والمراجعة</h1>
            <div style="font-size:13px;font-weight:400;color:#b45309;">
              اسم الحافظ: ${esc(monthly.userName)} &nbsp;|&nbsp; الفترة: ${esc(monthly.monthLabel)}
            </div>
          </div>
          <div style="text-align:left;font-size:11px;color:#64748b;white-space:nowrap;">
            <div style="font-weight:400;color:#0f3d2e;">تاريخ التصدير</div>
            <div>${esc(exportDateStr)}</div>
          </div>
        </div>

        <!-- ملخص الأرقام الأربعة -->
        <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:10px;margin-bottom:20px;text-align:center;">
          <div style="background:#f0fdf9;border:1px solid #99f6e4;border-radius:8px;padding:12px 8px;">
            <div style="font-size:17px;font-weight:400;color:#0f3d2e;">${esc(cyclesText)}</div>
            <div style="font-size:11px;font-weight:300;color:#0f766e;margin-top:3px;">دورات المراجعة</div>
          </div>
          <div style="background:#f0fdf9;border:1px solid #99f6e4;border-radius:8px;padding:12px 8px;">
            <div style="font-size:17px;font-weight:400;color:#0f3d2e;">${esc(surahsCountText)}</div>
            <div style="font-size:11px;font-weight:300;color:#0f766e;margin-top:3px;">السور المحفوظة</div>
          </div>
          <div style="background:#f0fdf9;border:1px solid #99f6e4;border-radius:8px;padding:12px 8px;">
            <div style="font-size:17px;font-weight:400;color:#0f3d2e;">${monthly.memoPages} صفحة</div>
            <div style="font-size:11px;font-weight:300;color:#0f766e;margin-top:3px;">الصفحات المحفوظة</div>
          </div>
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px 8px;">
            <div style="font-size:17px;font-weight:400;color:#334155;">${esc(absentText)}</div>
            <div style="font-size:11px;font-weight:300;color:#64748b;margin-top:3px;">أيام الغياب</div>
          </div>
        </div>

        <!-- 2. قائمة السور التي تم ختم حفظها هذا الشهر -->
        <div style="margin-bottom:18px;page-break-inside:avoid;">
          <h3 style="color:#0f3d2e;font-size:13.5px;font-weight:400;margin:0 0 10px 0;border-right:4px solid #059669;padding-right:8px;">
            السور المختومة خلال ${esc(monthly.monthLabel)} (${monthly.completedSurahsCount} سورة):
          </h3>
          ${completedSurahsHtml}
        </div>

        <!-- 3. تفاصيل مواضع الحفظ الجاري خلال هذا الشهر -->
        <div style="margin-bottom:18px;page-break-inside:avoid;">
          <h3 style="color:#0f3d2e;font-size:13.5px;font-weight:400;margin:0 0 10px 0;border-right:4px solid #d97706;padding-right:8px;">
            الحفظ الجاري خلال ${esc(monthly.monthLabel)}:
          </h3>
          ${inProgressHtml}
        </div>

        <!-- 4. ملخص المراجعة -->
        <div style="margin-bottom:14px;padding:12px 14px;background:#f0fdf9;border:1px solid #99f6e4;border-radius:8px;page-break-inside:avoid;">
          <h3 style="color:#0f3d2e;font-size:13.5px;font-weight:400;margin:0 0 8px 0;">ملخص المراجعة خلال ${esc(monthly.monthLabel)}:</h3>
          <div style="display:flex;flex-wrap:wrap;gap:18px;font-size:12px;color:#0f172a;">
            <div><strong>دورات المراجعة المكتملة:</strong> ${esc(cyclesText)}</div>
            <div><strong>الأجزاء التي تمت مراجعتها:</strong> ${monthly.reviewedJuz} جزء (${monthly.reviewDays} يوم مراجعة)</div>
            <div><strong>حجم دورة المحفوظ:</strong> ${monthly.totalCycleJuz} جزء</div>
          </div>
        </div>

        <!-- التذييل -->
        <div style="margin-top:18px;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;">
          <div>منصة سراج الرقمية — نورٌ يُثبّت صدرك، وآياتٌ لا تفلت</div>
          <div>تقرير موثق للحفظ والمراجعة</div>
        </div>
      </div>
    `;
  }

  function isCanvasHasInk(canvas) {
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return false;
    try {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      const sampleH = Math.min(h, 400);
      const data = ctx.getImageData(0, 0, w, sampleH).data;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i + 3] > 20 && (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245)) {
          return true;
        }
      }
      return false;
    } catch (_) {
      return true;
    }
  }

  function openRtlPrintView(reportHtml, titleText) {
    try {
      const docTitle = titleText || 'تقرير الحفظ والمراجعة - سراج';
      const printWin = window.open('', '_blank', 'width=860,height=920');
      if (printWin && printWin.document) {
        printWin.document.open();
        printWin.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(docTitle)}</title><style>@page{size:A4 portrait;margin:10mm;}body{margin:0;padding:16px;background:#ffffff;color:#0f172a;font-family:'IBM Plex Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body>${reportHtml}<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},250);};<\/script></body></html>`);
        printWin.document.close();
        return true;
      }
    } catch (_) { }

    // Inline fallback when popup window is blocked (mobile WebView / PWA standalone)
    let printRoot = document.getElementById('seraj-print-root');
    if (!printRoot) {
      printRoot = document.createElement('div');
      printRoot.id = 'seraj-print-root';
      document.body.appendChild(printRoot);
    }
    printRoot.innerHTML = reportHtml;
    document.body.classList.add('seraj-printing');
    const cleanupPrint = () => {
      document.body.classList.remove('seraj-printing');
      printRoot.innerHTML = '';
      window.removeEventListener('afterprint', cleanupPrint);
    };
    window.addEventListener('afterprint', cleanupPrint);
    setTimeout(() => {
      try { window.print(); } catch (_) { }
      setTimeout(cleanupPrint, 3000);
    }, 150);
    return true;
  }

  async function downloadSurahReportPDF() {
    const monthSel = $('reportMonthSelect');
    const activeYm = (monthSel && monthSel.value) || reportMonth || getCurrentYearMonth();
    const monthly = buildMonthlyReportData(activeYm);
    const reportHtml = renderFocusedReportPrintableHTML(monthly);
    const filename = `تقرير_${monthly.ym}_سراج.pdf`;
    await generatePdfFromHtml(reportHtml, filename, `تقرير ${monthly.monthLabel}`);
  }

  async function generatePdfFromHtml(reportHtml, filename, titleLabel) {
    const overlay = document.createElement('div');
    overlay.id = 'seraj-pdf-spinner-overlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(15,61,46,0.85);backdrop-filter:blur(4px);z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ffffff;font-family:"IBM Plex Sans Arabic",sans-serif;';
    overlay.innerHTML = `
      <div style="width:48px;height:48px;border:4px solid rgba(255,255,255,0.25);border-top-color:#10b981;border-radius:50%;animation:seraj-spin 0.8s linear infinite;margin-bottom:14px;"></div>
      <div style="font-size:1.15rem;font-weight:400;">جاري تجهيز ملف التقرير...</div>
      <div style="font-size:0.85rem;opacity:0.85;margin-top:6px;">لحظات بس ونجهّز لك ملف الـ PDF</div>
      <style>@keyframes seraj-spin{0%{transform:rotate(0deg);}100%{transform:rotate(360deg);}}</style>
    `;
    document.body.appendChild(overlay);

    if (document.fonts) {
      try {
        await Promise.all([
          document.fonts.ready,
          document.fonts.load('400 14px "IBM Plex Sans Arabic"').catch(() => { }),
          document.fonts.load('300 14px "IBM Plex Sans Arabic"').catch(() => { })
        ]);
      } catch (_) { }
    }

    const container = document.createElement('div');
    container.id = 'seraj-pdf-render-box';
    container.style.cssText = 'position:absolute;top:0;left:0;width:800px;min-height:200px;height:auto;overflow:visible;background:#ffffff;color:#0f172a;z-index:99998;padding:28px 32px;box-sizing:border-box;direction:rtl;font-family:"IBM Plex Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif;';
    container.innerHTML = reportHtml;
    document.body.appendChild(container);

    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 250)));

    let downloadSuccess = false;

    try {
      const jsPdfLib = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF || null;

      // Method 1 (Primary): htmlToImage Canvas -> non-blank check -> A4 sliced jsPDF
      if (window.htmlToImage && jsPdfLib) {
        try {
          const canvas = await window.htmlToImage.toCanvas(container, {
            quality: 0.98,
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            width: 800,
            height: container.scrollHeight
          });

          if (canvas && canvas.width > 0 && canvas.height > 0 && isCanvasHasInk(canvas)) {
            const pdf = new jsPdfLib({ orientation: 'portrait', unit: 'mm', format: 'a4' });
            const pageWidth = 210, pageHeight = 297, margin = 8;
            const usableWidth = pageWidth - (margin * 2);
            const usableHeight = pageHeight - (margin * 2);

            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            const sliceHeightPx = Math.floor(canvasWidth * (usableHeight / usableWidth));

            let currentY = 0;
            let pageNum = 0;

            while (currentY < canvasHeight) {
              if (pageNum > 0) pdf.addPage();
              const currentSliceHeight = Math.min(sliceHeightPx, canvasHeight - currentY);

              const pageCanvas = document.createElement('canvas');
              pageCanvas.width = canvasWidth;
              pageCanvas.height = currentSliceHeight;
              const ctx = pageCanvas.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvasWidth, currentSliceHeight);
              ctx.drawImage(canvas, 0, currentY, canvasWidth, currentSliceHeight, 0, 0, canvasWidth, currentSliceHeight);

              const pageData = pageCanvas.toDataURL('image/jpeg', 0.96);
              const renderHeightMm = (currentSliceHeight * usableWidth) / canvasWidth;
              pdf.addImage(pageData, 'JPEG', margin, margin, usableWidth, renderHeightMm);

              currentY += currentSliceHeight;
              pageNum++;
            }

            pdf.save(filename);
            downloadSuccess = true;
          }
        } catch (imgErr) {
          console.warn('htmlToImage canvas direct failed, trying html2pdf fallback:', imgErr);
        }
      }

      // Method 2: Standard html2pdf (html2canvas) with explicit scroll/dimensions
      if (!downloadSuccess && window.html2pdf) {
        try {
          const opt = {
            margin: [8, 8, 8, 8],
            filename: filename,
            image: { type: 'jpeg', quality: 0.96 },
            html2canvas: {
              scale: 2,
              useCORS: true,
              backgroundColor: '#ffffff',
              scrollX: 0,
              scrollY: 0,
              windowWidth: 800,
              windowHeight: container.scrollHeight
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
          };

          await window.html2pdf().set(opt).from(container).save();
          downloadSuccess = true;
        } catch (h2pErr) {
          console.warn('html2pdf direct failed, falling back to RTL print view:', h2pErr);
        }
      }

      // Clean temporary DOM before print fallback or toast
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (container && container.parentNode) container.parentNode.removeChild(container);

      if (downloadSuccess) {
        showToast('تم، حمّلنا التقرير');
      } else {
        openRtlPrintView(reportHtml, titleLabel);
        showToast('فتحنا لك معاينة الطباعة');
      }
    } catch (err) {
      console.error('Report export error:', err);
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (container && container.parentNode) container.parentNode.removeChild(container);
      openRtlPrintView(reportHtml, titleLabel);
    }
  }

  function attachExtraListeners() {

    // Manual Consolidation Input
    const manualReviewAddBtn = document.getElementById('manualReviewAddBtn');
    if (manualReviewAddBtn) {
      manualReviewAddBtn.addEventListener('click', () => {
        const input = document.getElementById('manualReviewInput');
        if (input && input.value.trim() !== '') {
          triggerHaptic(15);
          AppState.manualConsolidations = AppState.manualConsolidations || [];
          AppState.manualConsolidations.push({ id: Date.now().toString(), text: input.value.trim() });
          input.value = '';
          persistState();
          renderAll();
        }
      });
    }

    // ==========================================
    // Cycle Settings Modal (مودال إعدادات دورة المراجعة المطور)
    // ==========================================
    const openCycleSettingsBtn = document.getElementById('openCycleSettingsBtn');
    const closeSettingsModalBtn = document.getElementById('closeSettingsModalBtn');
    const cancelSettingsModalBtn = document.getElementById('cancelSettingsModalBtn');
    const saveSettingsModalBtn = document.getElementById('saveSettingsModalBtn');
    const cycleSettingsModal = document.getElementById('cycleSettingsModal');
    const modalReviewDaysInput = document.getElementById('modalReviewDaysInput');
    const modalDaysDecBtn = document.getElementById('modalDaysDecBtn');
    const modalDaysIncBtn = document.getElementById('modalDaysIncBtn');
    const modalCycleDaysChips = document.getElementById('modalCycleDaysChips');
    const modeCardDual = document.getElementById('modeCardDual');
    const modeCardSingle = document.getElementById('modeCardSingle');
    const modalReviewSystemSelect = document.getElementById('modalReviewSystemSelect');

    function syncCycleModalUI() {
      const currentDays = parseInt(modalReviewDaysInput?.value, 10) || 10;
      // مزامنة الأزرار السريعة (Chips)
      if (modalCycleDaysChips) {
        modalCycleDaysChips.querySelectorAll('.opt-chip').forEach((chip) => {
          const chipDays = parseInt(chip.getAttribute('data-days'), 10);
          chip.classList.toggle('active', chipDays === currentDays);
        });
      }

      // مزامنة بطاقات نظام المراجعة
      const currentMode = modalReviewSystemSelect?.value || 'dual';
      if (modeCardDual) modeCardDual.classList.toggle('selected', currentMode === 'dual');
      if (modeCardSingle) modeCardSingle.classList.toggle('selected', currentMode === 'single');
    }

    function selectReviewMode(mode) {
      triggerHaptic(15);
      if (modalReviewSystemSelect) modalReviewSystemSelect.value = mode;
      syncCycleModalUI();
    }

    function closeCycleModal() {
      triggerHaptic(10);
      if (cycleSettingsModal) {
        cycleSettingsModal.style.display = 'none';
        cycleSettingsModal.hidden = true;
      }
    }

    if (openCycleSettingsBtn && cycleSettingsModal) {
      openCycleSettingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerHaptic(15);
        const days = typeof getCycleDaysCount === 'function' ? getCycleDaysCount() : (AppState.totalCycleDays || 10);
        const mode = AppState.reviewSystemMode || 'dual';

        if (modalReviewDaysInput) modalReviewDaysInput.value = days;
        if (modalReviewSystemSelect) modalReviewSystemSelect.value = mode;

        syncCycleModalUI();
        cycleSettingsModal.hidden = false;
        cycleSettingsModal.style.display = 'flex';
      });
    }

    // أزرار زيادة ونقصان الأيام (Stepper)
    if (modalDaysDecBtn && modalReviewDaysInput) {
      modalDaysDecBtn.addEventListener('click', () => {
        triggerHaptic(10);
        let val = parseInt(modalReviewDaysInput.value, 10) || 10;
        if (val > 1) {
          modalReviewDaysInput.value = val - 1;
          syncCycleModalUI();
        }
      });
    }

    if (modalDaysIncBtn && modalReviewDaysInput) {
      modalDaysIncBtn.addEventListener('click', () => {
        triggerHaptic(10);
        let val = parseInt(modalReviewDaysInput.value, 10) || 10;
        if (val < 365) {
          modalReviewDaysInput.value = val + 1;
          syncCycleModalUI();
        }
      });
    }

    if (modalReviewDaysInput) {
      modalReviewDaysInput.addEventListener('input', () => {
        let val = parseInt(modalReviewDaysInput.value, 10);
        if (val > 365) modalReviewDaysInput.value = 365;
        syncCycleModalUI();
      });
    }

    // الضغط على الخيارات السريعة للأيام (Preset Chips)
    if (modalCycleDaysChips && modalReviewDaysInput) {
      modalCycleDaysChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.opt-chip');
        if (!chip) return;
        triggerHaptic(15);
        const days = chip.getAttribute('data-days');
        if (days) {
          modalReviewDaysInput.value = days;
          syncCycleModalUI();
        }
      });
    }

    // بطاقات اختيار نظام المراجعة
    if (modeCardDual) {
      modeCardDual.addEventListener('click', () => selectReviewMode('dual'));
      modeCardDual.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectReviewMode('dual');
        }
      });
    }

    if (modeCardSingle) {
      modeCardSingle.addEventListener('click', () => selectReviewMode('single'));
      modeCardSingle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectReviewMode('single');
        }
      });
    }

    if (closeSettingsModalBtn) closeSettingsModalBtn.addEventListener('click', closeCycleModal);
    if (cancelSettingsModalBtn) cancelSettingsModalBtn.addEventListener('click', closeCycleModal);

    // إغلاق النافذة عند الضغط على الخلفية
    if (cycleSettingsModal) {
      cycleSettingsModal.addEventListener('click', (e) => {
        if (e.target === cycleSettingsModal) {
          closeCycleModal();
        }
      });
    }

    // حفظ الإعدادات
    if (saveSettingsModalBtn && cycleSettingsModal) {
      saveSettingsModalBtn.addEventListener('click', () => {
        triggerHaptic(20);
        const newDays = parseInt(modalReviewDaysInput?.value, 10);
        const newMode = modalReviewSystemSelect?.value || 'dual';

        if (newDays >= 1 && newDays <= 365) {
          AppState.reviewSystemMode = newMode;
          closeCycleModal();

          if (typeof updateCycleDaysCount === 'function') {
            updateCycleDaysCount(newDays, false);
          } else {
            AppState.totalCycleDays = newDays;
            if (typeof renderTenDayScheduleTable === 'function') renderTenDayScheduleTable();
            if (typeof renderDailyChecklist === 'function') renderDailyChecklist();
          }

          persistState();
          if (typeof renderAll === 'function') renderAll();
          showToast('تم، حفظنا إعدادات الدورة');
        } else {
          showToast('اكتب رقم بين 1 و 365');
        }
      });
    }

    // Event Delegation for dynamic buttons
    document.addEventListener('click', (e) => {
      const retryBtn = e.target.closest('.btn-retry-wajh');
      if (retryBtn) {
        triggerHaptic(15);
        const surah = retryBtn.getAttribute('data-surah-name');
        const pIdx = retryBtn.getAttribute('data-page-idx');
        const pNum = retryBtn.getAttribute('data-page-num');
        const text = `سورة ${surah} - وجه ${pIdx} (ص ${pNum})`;

        // Visual effect
        retryBtn.style.transition = 'all 0.4s ease';
        retryBtn.style.transform = 'rotate(180deg) scale(1.2)';
        retryBtn.style.color = '#15803d';

        setTimeout(() => {
          retryBtn.style.transform = 'rotate(0deg) scale(1)';
          retryBtn.style.color = 'var(--primary-medium)';
        }, 500);

        AppState.manualConsolidations = AppState.manualConsolidations || [];
        AppState.manualConsolidations.push({ id: Date.now().toString() + Math.random(), text: text });
        persistState();
        renderAll();
        showToast('تمت الإضافة لقسم التثبيت');
      }

      const removeBtn = e.target.closest('.btn-remove-consolidation');
      if (removeBtn) {
        triggerHaptic(15);
        const id = removeBtn.getAttribute('data-id');
        if (AppState.manualConsolidations) {
          AppState.manualConsolidations = AppState.manualConsolidations.filter(item => item.id !== id);
          persistState();
          renderAll();
        }
      }

      const dummyBtn = e.target.closest('.btn-review-repeat-dummy');
      if (dummyBtn) {
        triggerHaptic(10);
        // Do nothing, just stays
      }
    });

    const missedToggleBtn = $('missedToggleBtn');
    if (missedToggleBtn) {
      missedToggleBtn.addEventListener('click', () => {
        const opts = $('missedOptions'), open = opts ? opts.hidden : false;
        if (opts) opts.hidden = !open;
        missedToggleBtn.setAttribute('aria-expanded', String(open));
        const mCard = $('missedCard');
        if (mCard) mCard.classList.toggle('open', open);
      });
    }

    const missedChips = $('missedChips');
    if (missedChips) {
      missedChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.missed-chip'); if (!chip) return;
        triggerHaptic(15);
        const log = getCurrentDailyLog(), act = activeKeys(getSelectedDayRoutine()), k = chip.dataset.missed;
        if (k === 'all') { const on = act.every(x => log.missed[x]); act.forEach(x => { log.missed[x] = !on; }); }
        else log.missed[k] = !log.missed[k];
        persistState(); renderDailyChecklist(); renderDateScroller(); renderReports();
      });
    }
    const monthSel = $('reportMonthSelect');
    if (monthSel) {
      monthSel.addEventListener('change', (e) => { reportMonth = e.target.value; renderReports(); });
    }
    const downloadPdfBtn = $('downloadSurahPdfBtn');
    if (downloadPdfBtn) {
      downloadPdfBtn.addEventListener('click', () => {
        triggerHaptic(20);
        downloadSurahReportPDF();
      });
    }

    // مراجعة مستعجلة لإختبار
    const openExamBtn = $('openUrgentExamBtn');
    if (openExamBtn) {
      openExamBtn.addEventListener('click', () => {
        triggerHaptic(20);
        openUrgentExamModal();
      });
    }

    const closeExamBtn = $('closeUrgentExamModalBtn');
    if (closeExamBtn) {
      closeExamBtn.addEventListener('click', () => {
        triggerHaptic(15);
        closeUrgentExamModal();
      });
    }

    const generateExamBtn = $('generateUrgentExamPlanBtn');
    if (generateExamBtn) {
      generateExamBtn.addEventListener('click', () => {
        triggerHaptic(20);
        createUrgentExamPlan();
      });
    }

    const examSplitToggle = $('examSplitByDaysToggle');
    if (examSplitToggle) {
      examSplitToggle.addEventListener('change', () => {
        triggerHaptic(15);
        const wrapper = examSplitToggle.closest('.exam-split-days-toggle');
        if (wrapper) wrapper.classList.toggle('is-checked', examSplitToggle.checked);
        if (AppState.urgentExamPlan) {
          const sDate = $('examStartDate') ? $('examStartDate').value : '';
          const eDate = $('examEndDate') ? $('examEndDate').value : '';
          if (sDate && eDate && parseDate(eDate) >= parseDate(sDate)) {
            AppState.urgentExamPlan.startDate = sDate;
            AppState.urgentExamPlan.endDate = eDate;
          }
          AppState.urgentExamPlan.splitByDays = examSplitToggle.checked;
          persistState();
          renderUrgentExamModal();
        }
      });
    }

    // توثيق الإنجاز ومشاركة التقرير مع الأستاذة
    const docBtn = $('docSnapshotBtn');
    if (docBtn) {
      docBtn.addEventListener('click', () => {
        captureHomeDocumentation();
      });
    }

    const closeDocBtn = $('closeDocModalBtn');
    if (closeDocBtn) {
      closeDocBtn.addEventListener('click', () => {
        triggerHaptic(15);
        const modal = $('docSnapshotModal');
        if (modal) modal.hidden = true;
      });
    }

    const shareBtn = $('shareDocBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        shareDocAchievement();
      });
    }

    const downloadImgBtn = $('downloadDocImgBtn');
    if (downloadImgBtn) {
      downloadImgBtn.addEventListener('click', () => {
        downloadDocImage();
      });
    }
  }

  // ---------- مراجعة مستعجلة لإختبار ----------
  const QURAN_SURAH_PAGES = {
    1: { startPage: 1, pagesCount: 1 },
    2: { startPage: 2, pagesCount: 48 },
    3: { startPage: 50, pagesCount: 27 },
    4: { startPage: 77, pagesCount: 30 },
    5: { startPage: 106, pagesCount: 22 },
    6: { startPage: 128, pagesCount: 23 },
    7: { startPage: 151, pagesCount: 26 },
    8: { startPage: 177, pagesCount: 10 },
    9: { startPage: 187, pagesCount: 21 },
    10: { startPage: 208, pagesCount: 14 },
    11: { startPage: 221, pagesCount: 15 },
    12: { startPage: 235, pagesCount: 14 },
    13: { startPage: 249, pagesCount: 7 },
    14: { startPage: 255, pagesCount: 7 },
    15: { startPage: 262, pagesCount: 6 },
    16: { startPage: 267, pagesCount: 15 },
    17: { startPage: 282, pagesCount: 12 },
    18: { startPage: 293, pagesCount: 12 },
    19: { startPage: 305, pagesCount: 8 },
    20: { startPage: 312, pagesCount: 10 },
    21: { startPage: 322, pagesCount: 10 },
    22: { startPage: 332, pagesCount: 10 },
    23: { startPage: 342, pagesCount: 8 },
    24: { startPage: 350, pagesCount: 10 },
    25: { startPage: 359, pagesCount: 8 },
    26: { startPage: 367, pagesCount: 10 },
    27: { startPage: 377, pagesCount: 9 },
    28: { startPage: 385, pagesCount: 12 },
    29: { startPage: 396, pagesCount: 9 },
    30: { startPage: 404, pagesCount: 7 },
    31: { startPage: 411, pagesCount: 4 },
    32: { startPage: 415, pagesCount: 3 },
    33: { startPage: 418, pagesCount: 10 },
    34: { startPage: 428, pagesCount: 7 },
    35: { startPage: 434, pagesCount: 7 },
    36: { startPage: 440, pagesCount: 6 },
    37: { startPage: 446, pagesCount: 7 },
    38: { startPage: 453, pagesCount: 6 },
    39: { startPage: 458, pagesCount: 10 },
    40: { startPage: 467, pagesCount: 10 },
    41: { startPage: 477, pagesCount: 6 },
    42: { startPage: 483, pagesCount: 7 },
    43: { startPage: 489, pagesCount: 7 },
    44: { startPage: 496, pagesCount: 3 },
    45: { startPage: 499, pagesCount: 4 },
    46: { startPage: 502, pagesCount: 5 },
    47: { startPage: 507, pagesCount: 4 },
    48: { startPage: 511, pagesCount: 5 },
    49: { startPage: 515, pagesCount: 3 },
    50: { startPage: 518, pagesCount: 3 },
    51: { startPage: 520, pagesCount: 4 },
    52: { startPage: 523, pagesCount: 3 },
    53: { startPage: 526, pagesCount: 3 },
    54: { startPage: 528, pagesCount: 4 },
    55: { startPage: 531, pagesCount: 4 },
    56: { startPage: 534, pagesCount: 4 },
    57: { startPage: 537, pagesCount: 5 },
    58: { startPage: 542, pagesCount: 4 },
    59: { startPage: 545, pagesCount: 4 },
    60: { startPage: 549, pagesCount: 3 },
    61: { startPage: 551, pagesCount: 2 },
    62: { startPage: 553, pagesCount: 2 },
    63: { startPage: 554, pagesCount: 2 },
    64: { startPage: 556, pagesCount: 2 },
    65: { startPage: 558, pagesCount: 2 },
    66: { startPage: 560, pagesCount: 2 },
    67: { startPage: 562, pagesCount: 3 },
    68: { startPage: 564, pagesCount: 3 },
    69: { startPage: 566, pagesCount: 3 },
    70: { startPage: 568, pagesCount: 3 },
    71: { startPage: 570, pagesCount: 2 },
    72: { startPage: 572, pagesCount: 2 },
    73: { startPage: 574, pagesCount: 2 },
    74: { startPage: 575, pagesCount: 3 },
    75: { startPage: 577, pagesCount: 2 },
    76: { startPage: 578, pagesCount: 3 },
    77: { startPage: 580, pagesCount: 2 },
    78: { startPage: 582, pagesCount: 2 },
    79: { startPage: 583, pagesCount: 2 },
    80: { startPage: 585, pagesCount: 1 },
    81: { startPage: 586, pagesCount: 1 },
    82: { startPage: 587, pagesCount: 1 },
    83: { startPage: 587, pagesCount: 2 },
    84: { startPage: 589, pagesCount: 2 },
    85: { startPage: 590, pagesCount: 1 },
    86: { startPage: 591, pagesCount: 1 },
    87: { startPage: 591, pagesCount: 1 },
    88: { startPage: 592, pagesCount: 2 },
    89: { startPage: 593, pagesCount: 2 },
    90: { startPage: 594, pagesCount: 1 },
    91: { startPage: 595, pagesCount: 1 },
    92: { startPage: 595, pagesCount: 1 },
    93: { startPage: 596, pagesCount: 1 },
    94: { startPage: 596, pagesCount: 1 },
    95: { startPage: 597, pagesCount: 1 },
    96: { startPage: 597, pagesCount: 1 },
    97: { startPage: 598, pagesCount: 1 },
    98: { startPage: 598, pagesCount: 2 },
    99: { startPage: 599, pagesCount: 1 },
    100: { startPage: 599, pagesCount: 1 },
    101: { startPage: 600, pagesCount: 1 },
    102: { startPage: 600, pagesCount: 1 },
    103: { startPage: 601, pagesCount: 1 },
    104: { startPage: 601, pagesCount: 1 },
    105: { startPage: 601, pagesCount: 1 },
    106: { startPage: 602, pagesCount: 1 },
    107: { startPage: 602, pagesCount: 1 },
    108: { startPage: 602, pagesCount: 1 },
    109: { startPage: 603, pagesCount: 1 },
    110: { startPage: 603, pagesCount: 1 },
    111: { startPage: 603, pagesCount: 1 },
    112: { startPage: 604, pagesCount: 1 },
    113: { startPage: 604, pagesCount: 1 },
    114: { startPage: 604, pagesCount: 1 }
  };

  function getJuzsForSurahRange(fromId, toId) {
    const juzs = [];
    JUZ_SURAH_MAP.forEach(item => {
      if (item.to >= fromId && item.from <= toId) {
        if (!juzs.includes(item.juz)) juzs.push(item.juz);
      }
    });
    return juzs.length ? juzs : [1];
  }

  function populateExamSurahSelects() {
    const fromSel = $('examFromSurahSelect');
    const toSel = $('examToSurahSelect');
    if (!fromSel || !toSel || fromSel.children.length > 0) return;

    if (window.QURAN_SURAHS) {
      window.QURAN_SURAHS.forEach(s => {
        const opt1 = document.createElement('option');
        opt1.value = s.id;
        opt1.textContent = `${s.id}. سورة ${s.name}`;
        fromSel.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = s.id;
        opt2.textContent = `${s.id}. سورة ${s.name}`;
        toSel.appendChild(opt2);
      });
    }

    if ($('examStartDate')) $('examStartDate').value = getTodayDateString();
    const future = new Date();
    future.setDate(future.getDate() + 7);
    const y = future.getFullYear(), m = String(future.getMonth() + 1).padStart(2, '0'), d = String(future.getDate()).padStart(2, '0');
    if ($('examEndDate')) $('examEndDate').value = `${y}-${m}-${d}`;

    fromSel.value = 1;
    toSel.value = 5;
  }

  function openUrgentExamModal() {
    try {
      populateExamSurahSelects();
      renderUrgentExamModal();
    } catch (err) {
      console.error('Error in openUrgentExamModal prep:', err);
    }
    const toolsBtn = document.querySelector('.nav-item-btn[data-tab="view-tools"]');
    if (toolsBtn) toolsBtn.click();
    if (typeof showToolsSubpage === 'function') {
      showToolsSubpage('settingsExamSubpage');
    }
  }

  function closeUrgentExamModal() {
    if (typeof hideToolsSubpages === 'function') {
      hideToolsSubpages();
    }
  }

  function createUrgentExamPlan() {
    const startStr = $('examStartDate').value;
    const endStr = $('examEndDate').value;
    const fromId = parseInt($('examFromSurahSelect').value) || 1;
    const toId = parseInt($('examToSurahSelect').value) || 114;

    if (fromId > toId) {
      showToast('نطاق السور اللي اخترته مو صحيح');
      return;
    }

    if (startStr && endStr && parseDate(endStr) < parseDate(startStr)) {
      showToast('تاريخ النهاية لازم يكون بعد البداية');
      return;
    }

    const splitToggle = $('examSplitByDaysToggle');
    const splitByDays = splitToggle ? !!splitToggle.checked : !!(AppState.urgentExamPlan && AppState.urgentExamPlan.splitByDays);

    const surahsList = window.QURAN_SURAHS.filter(s => s.id >= fromId && s.id <= toId);
    const includedJuzs = getJuzsForSurahRange(fromId, toId);

    const juzsState = {};
    includedJuzs.forEach(j => { juzsState[j] = false; });

    const existingSurahs = (AppState.urgentExamPlan && AppState.urgentExamPlan.surahs) || {};
    const surahsState = {};
    surahsList.forEach(s => {
      const existing = existingSurahs[s.id];
      const pageMeta = QURAN_SURAH_PAGES[s.id] || { startPage: 1, pagesCount: 1 };
      const pagesState = {};
      for (let p = 1; p <= pageMeta.pagesCount; p++) {
        pagesState[p] = existing && existing.pages && existing.pages[p] !== undefined ? existing.pages[p] : false;
      }

      surahsState[s.id] = {
        id: s.id,
        name: s.name,
        verses: s.verses,
        startPage: pageMeta.startPage,
        pagesCount: pageMeta.pagesCount,
        checked: existing ? !!existing.checked : false,
        pages: pagesState,
        difficulty: existing ? (existing.difficulty || '') : '',
        hardPages: existing ? (existing.hardPages || '') : ''
      };
    });

    AppState.urgentExamPlan = {
      startDate: startStr,
      endDate: endStr,
      fromSurahId: fromId,
      toSurahId: toId,
      fromSurahName: surahsList[0].name,
      toSurahName: surahsList[surahsList.length - 1].name,
      splitByDays,
      juzs: juzsState,
      surahs: surahsState
    };

    persistState();
    renderUrgentExamModal();
    showToast('تم، سوّينا لك خطة المراجعة');
  }

  window.urgentExamAccordionState = window.urgentExamAccordionState || {};

  function formatArabicDays(n) {
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومان';
    if (n >= 3 && n <= 10) return `${n} أيام`;
    return `${n} يوماً`;
  }

  function recalcUrgentExamSurahAndJuz(plan, surahKeys, surahId) {
    const numericId = parseInt(surahId, 10);
    const s = plan.surahs[surahId];
    if (s && s.pages) {
      s.checked = Object.values(s.pages).every(v => v === true);
    }
    const matchingJuz = JUZ_SURAH_MAP.find(m => numericId >= m.from && numericId <= m.to);
    if (matchingJuz && plan.juzs) {
      const jId = matchingJuz.juz;
      const surahsInJuz = surahKeys.map(k => plan.surahs[k]).filter(sItem => sItem && sItem.id >= matchingJuz.from && sItem.id <= matchingJuz.to);
      plan.juzs[jId] = surahsInJuz.length > 0 && surahsInJuz.every(sItem => sItem.checked);
    }
  }

  function renderExamPageTileHtml(surah, pIdx) {
    const isDone = !!(surah.pages && surah.pages[pIdx]);
    const pNum = (surah.startPage || 1) + parseInt(pIdx, 10) - 1;
    return `
      <div style="display:flex; align-items:center; background:${isDone ? '#f0fdf4' : 'var(--bg-subtle)'}; border:1px solid ${isDone ? '#bbf7d0' : 'var(--border-light)'}; border-radius:6px; overflow:hidden;">
        <label style="display:flex;align-items:center;gap:6px;padding:6px 8px;cursor:pointer;font-size:0.76rem;user-select:none;flex:1; margin:0;">
          <input type="checkbox" class="exam-page-check" data-surah="${surah.id}" data-page="${pIdx}" ${isDone ? 'checked' : ''} />
          <span style="font-weight:400;color:${isDone ? '#166534' : 'var(--text-main)'};">وجه ${pIdx} <span style="font-size:0.68rem;color:var(--text-muted);">(ص ${pNum})</span></span>
        </label>
        <button type="button" class="btn-retry-wajh" data-surah-name="${esc(surah.name)}" data-page-idx="${pIdx}" data-page-num="${pNum}" style="background:transparent; border:none; border-right:1px solid ${isDone ? '#bbf7d0' : 'var(--border-light)'}; cursor:pointer; color:var(--primary-medium); padding:0 8px; display:flex; align-items:center; justify-content:center; align-self:stretch;" title="إضافة لقسم التثبيت">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/></svg>
        </button>
      </div>
    `;
  }

  function buildUrgentExamDayBuckets(plan, surahKeys) {
    const allFaces = [];
    surahKeys.forEach(k => {
      const s = plan.surahs[k];
      if (!s || !s.pages) return;
      const totalP = s.pagesCount || Object.keys(s.pages).length || 1;
      for (let p = 1; p <= totalP; p++) {
        const pKey = String(p);
        allFaces.push({
          surah: s,
          pIdx: pKey,
          pageNum: (s.startPage || 1) + p - 1,
          done: !!s.pages[pKey]
        });
      }
    });

    const startStr = plan.startDate || getTodayDateString();
    const endStr = plan.endDate || startStr;
    const startD = parseDate(startStr);
    const endD = parseDate(endStr);
    const rawDays = Math.round((endD - startD) / 86400000) + 1;
    const totalDays = Math.max(1, rawDays);
    const totalFaces = allFaces.length;
    const activeDaysCount = totalFaces > 0 ? Math.min(totalDays, totalFaces) : totalDays;

    const buckets = [];
    const baseSize = Math.floor(totalFaces / activeDaysCount);
    const remainder = totalFaces % activeDaysCount;
    let cursor = 0;

    for (let i = 0; i < activeDaysCount; i++) {
      const count = baseSize + (i < remainder ? 1 : 0);
      const dayFaces = allFaces.slice(cursor, cursor + count);
      cursor += count;

      const dObj = new Date(startD.getTime());
      dObj.setDate(startD.getDate() + i);
      const dayNum = i + 1;
      const dateLabel = `${ARABIC_DAYS[dObj.getDay()]} (${dObj.getDate()}/${dObj.getMonth() + 1})`;

      const surahGroups = [];
      dayFaces.forEach(f => {
        const lastGroup = surahGroups[surahGroups.length - 1];
        if (lastGroup && lastGroup.surah.id === f.surah.id) {
          lastGroup.pages.push(f.pIdx);
        } else {
          surahGroups.push({ surah: f.surah, pages: [f.pIdx] });
        }
      });

      buckets.push({
        dayNum,
        dateLabel,
        faces: dayFaces,
        surahGroups
      });
    }

    return {
      buckets,
      totalDays,
      totalFaces,
      extraReviewDays: Math.max(0, totalDays - activeDaysCount)
    };
  }

  function renderUrgentExamModal() {
    const container = $('urgentExamContent');
    if (!container) return;

    try {
      const plan = AppState.urgentExamPlan;
      if (!plan || !plan.surahs) {
        container.innerHTML = `
          <p style="font-size:0.82rem;color:var(--text-muted);text-align:center;padding:24px 0;">
            باقي ما سوّيت خطة مراجعة مستعجلة. حدّد التواريخ والسور واضغط الزر فوق.
          </p>
        `;
        return;
      }

      const fromId = parseInt(plan.fromSurahId) || 1;
      const toId = parseInt(plan.toSurahId) || 114;

      if ($('examStartDate') && plan.startDate) $('examStartDate').value = plan.startDate;
      if ($('examEndDate') && plan.endDate) $('examEndDate').value = plan.endDate;
      if ($('examFromSurahSelect')) $('examFromSurahSelect').value = fromId;
      if ($('examToSurahSelect')) $('examToSurahSelect').value = toId;

      const splitToggleEl = $('examSplitByDaysToggle');
      if (splitToggleEl) {
        splitToggleEl.checked = !!plan.splitByDays;
        const wrapperEl = splitToggleEl.closest('.exam-split-days-toggle');
        if (wrapperEl) wrapperEl.classList.toggle('is-checked', !!plan.splitByDays);
      }

      // Refresh surah names from master data
      if (window.QURAN_SURAHS) {
        const s1 = window.QURAN_SURAHS.find(s => s.id === fromId);
        const s2 = window.QURAN_SURAHS.find(s => s.id === toId);
        if (s1) plan.fromSurahName = s1.name;
        if (s2) plan.toSurahName = s2.name;
      }

      // 1. Purge any surahs in plan.surahs that are OUTSIDE [fromId, toId]
      let stateMutated = false;
      Object.keys(plan.surahs).forEach(k => {
        const numId = parseInt(k, 10);
        if (numId < fromId || numId > toId) {
          delete plan.surahs[k];
          stateMutated = true;
        }
      });

      // 2. Ensure all surahs in range are present
      if (window.QURAN_SURAHS) {
        const surahsInRange = window.QURAN_SURAHS.filter(s => s.id >= fromId && s.id <= toId);
        surahsInRange.forEach(s => {
          if (!plan.surahs[s.id]) {
            const pageMeta = QURAN_SURAH_PAGES[s.id] || { startPage: 1, pagesCount: 1 };
            const pagesState = {};
            for (let p = 1; p <= pageMeta.pagesCount; p++) {
              pagesState[p] = false;
            }
            plan.surahs[s.id] = {
              id: s.id,
              name: s.name,
              verses: s.verses,
              startPage: pageMeta.startPage,
              pagesCount: pageMeta.pagesCount,
              checked: false,
              pages: pagesState,
              difficulty: '',
              hardPages: ''
            };
            stateMutated = true;
          }
        });
      }

      // 3. Expected Juzs for this exact surah range
      const expectedJuzs = getJuzsForSurahRange(fromId, toId);
      const expectedJuzSet = new Set(expectedJuzs);
      if (!plan.juzs) plan.juzs = {};
      Object.keys(plan.juzs).forEach(jId => {
        if (!expectedJuzSet.has(parseInt(jId, 10))) {
          delete plan.juzs[jId];
          stateMutated = true;
        }
      });
      expectedJuzs.forEach(jId => {
        if (plan.juzs[jId] === undefined) {
          plan.juzs[jId] = false;
          stateMutated = true;
        }
      });

      if (stateMutated) {
        persistState();
      }

      // Sorted surahKeys strictly in numeric order
      const surahKeys = Object.keys(plan.surahs)
        .map(k => parseInt(k, 10))
        .filter(id => id >= fromId && id <= toId)
        .sort((a, b) => a - b)
        .map(String);

      const juzKeys = expectedJuzs.map(String);

      // Ensure pages state initialized for older plans
      surahKeys.forEach(k => {
        const s = plan.surahs[k];
        const meta = QURAN_SURAH_PAGES[s.id] || { startPage: 1, pagesCount: 1 };
        if (!s.startPage) s.startPage = meta.startPage;
        if (!s.pagesCount) s.pagesCount = meta.pagesCount;
        if (!s.pages) {
          s.pages = {};
          for (let p = 1; p <= s.pagesCount; p++) {
            s.pages[p] = !!s.checked;
          }
        }
      });

      let totalPagesCount = 0;
      let completedPagesCount = 0;

      surahKeys.forEach(k => {
        const s = plan.surahs[k];
        const pKeys = Object.keys(s.pages);
        totalPagesCount += pKeys.length;
        pKeys.forEach(p => {
          if (s.pages[p]) completedPagesCount++;
        });
      });

      const percent = totalPagesCount > 0 ? Math.round((completedPagesCount / totalPagesCount) * 100) : 0;
      const hardSurahs = surahKeys.filter(k => plan.surahs[k].difficulty === 'hard' || (plan.surahs[k].hardPages && plan.surahs[k].hardPages.trim() !== ''));

      // Map Surahs into Juz groups
      const juzGroups = {};
      juzKeys.forEach(jId => {
        juzGroups[jId] = [];
      });

      surahKeys.forEach(sId => {
        const numericId = parseInt(sId, 10);
        const matchingJuz = JUZ_SURAH_MAP.find(m => numericId >= m.from && numericId <= m.to);
        const targetJuz = matchingJuz ? String(matchingJuz.juz) : (juzKeys[0] || '1');
        if (!juzGroups[targetJuz]) juzGroups[targetJuz] = [];
        juzGroups[targetJuz].push(plan.surahs[sId]);
      });

      const dayPlan = plan.splitByDays ? buildUrgentExamDayBuckets(plan, surahKeys) : null;

      const listSectionHtml = plan.splitByDays ? `
      <div style="margin-bottom:16px;">
        <h4 style="font-size:0.88rem;font-weight:400;color:var(--primary-medium);margin-bottom:10px;display:flex;align-items:center;gap:6px;">
          <span>قائمة المراجعة الموزعة حسب الأيام</span>
          <span style="font-size:0.72rem;color:var(--text-muted);font-weight:normal;">(${formatArabicDays(dayPlan.buckets.length)})</span>
        </h4>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${dayPlan.buckets.map(b => {
        const doneDayFaces = b.faces.filter(f => !!(plan.surahs[f.surah.id] && plan.surahs[f.surah.id].pages[f.pIdx])).length;
        const isDayComplete = b.faces.length > 0 && doneDayFaces === b.faces.length;
        const isDayCollapsed = window.urgentExamAccordionState['day-' + b.dayNum] === true;

        return `
              <div class="juz-accordion-card">
                <div class="juz-accordion-header" data-day="${b.dayNum}">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="juz-accordion-arrow" style="transition:transform 0.2s;display:inline-block;transform:${isDayCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'};">▼</span>
                    <input type="checkbox" class="exam-day-check" data-day="${b.dayNum}" ${isDayComplete ? 'checked' : ''} onclick="event.stopPropagation();" />
                    <strong style="font-size:0.92rem;color:var(--primary-medium);">اليوم ${b.dayNum} - ${esc(b.dateLabel)}</strong>
                    <span style="font-size:0.72rem;color:var(--text-muted);">(${b.faces.length} ${b.faces.length === 1 ? 'وجه' : 'أوجه'})</span>
                  </div>
                  <div>
                    ${isDayComplete ? '<span style="font-size:0.72rem;color:#15803d;font-weight:300;background:#dcfce7;padding:3px 8px;border-radius:12px;">تم إنجاز اليوم بالكامل</span>' : `<span style="font-size:0.72rem;color:var(--text-muted);">${doneDayFaces} من ${b.faces.length} وجه</span>`}
                  </div>
                </div>

                <div class="juz-accordion-body ${isDayCollapsed ? 'collapsed' : ''}" id="dayBody-${b.dayNum}">
                  ${b.surahGroups.map(sg => {
          const s = sg.surah;
          const doneInSg = sg.pages.filter(p => !!(s.pages && s.pages[p])).length;
          const isSgDone = sg.pages.length > 0 && doneInSg === sg.pages.length;
          const firstP = sg.pages[0];
          const lastP = sg.pages[sg.pages.length - 1];
          const rangeHint = firstP === lastP ? `وجه ${firstP}` : `وجه ${firstP} - ${lastP}`;
          const daySurahKey = `${b.dayNum}-${s.id}`;
          const isSgCollapsed = window.urgentExamAccordionState['day-surah-' + daySurahKey] === true;

          return `
                      <div class="surah-accordion-card ${isSgDone ? 'surah-done-card' : ''}">
                        <div class="surah-accordion-header" data-day-surah="${daySurahKey}">
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <span class="surah-accordion-arrow" style="transition:transform 0.2s;display:inline-block;transform:${isSgCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'};">▼</span>
                            <input type="checkbox" class="exam-day-surah-check" data-surah="${s.id}" data-pages="${sg.pages.join(',')}" ${isSgDone ? 'checked' : ''} onclick="event.stopPropagation();" />
                            <strong style="font-size:0.86rem;color:var(--text-main);">${s.id}. سورة ${esc(s.name)}</strong>
                            <span style="font-size:0.72rem;color:var(--text-muted);">(${rangeHint})</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:6px;">
                            ${isSgDone ? '<span class="badge-done" style="background:#15803d;color:#ffffff;padding:2px 8px;border-radius:12px;font-size:0.7rem;font-weight:300;">تم الإنجاز</span>' : `<span style="font-size:0.72rem;color:var(--text-muted);">${doneInSg} من ${sg.pages.length} وجه</span>`}
                          </div>
                        </div>

                        <div class="surah-accordion-body ${isSgCollapsed ? 'collapsed' : ''}" id="daySurahBody-${daySurahKey}">
                          <div style="margin-bottom:10px;">
                            <div style="font-size:0.76rem;font-weight:300;color:var(--primary-medium);margin-bottom:8px;">
                              أوجه سورة ${esc(s.name)} المقررة لهذا اليوم:
                            </div>
                            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(130px, 1fr));gap:6px;">
                              ${sg.pages.map(pIdx => renderExamPageTileHtml(s, pIdx)).join('')}
                            </div>
                          </div>
                        </div>
                      </div>
                    `;
        }).join('')}
                </div>
              </div>
            `;
      }).join('')}
        </div>
        ${dayPlan.extraReviewDays > 0 ? `<p style="font-size:0.74rem;color:var(--text-muted);margin:10px 2px 0;">ملاحظة: الفترة المحددة ${formatArabicDays(dayPlan.totalDays)} مقابل ${dayPlan.totalFaces} وجهاً، فتم توزيع الأوجه بمعدل وجه يومياً على ${formatArabicDays(dayPlan.buckets.length)} وتتبقى ${formatArabicDays(dayPlan.extraReviewDays)} للمراجعة الشاملة والتمكين.</p>` : ''}
      </div>
    ` : `
      <div style="margin-bottom:16px;">
        <h4 style="font-size:0.88rem;font-weight:400;color:var(--primary-medium);margin-bottom:10px;display:flex;align-items:center;gap:6px;">
          <span>قائمة الأجزاء والسور والأوجه المقررة</span>
          <span style="font-size:0.72rem;color:var(--text-muted);font-weight:normal;">(${juzKeys.length} أجزاء)</span>
        </h4>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${Object.keys(juzGroups).map(jId => {
        const surahsInJuz = juzGroups[jId];
        const isJuzComplete = surahsInJuz.length > 0 && surahsInJuz.every(s => s.checked);
        const juzDoneSurahs = surahsInJuz.filter(s => s.checked).length;
        const isJuzCollapsed = window.urgentExamAccordionState['juz-' + jId] === true;

        return `
              <div class="juz-accordion-card">
                <div class="juz-accordion-header" data-juz="${jId}">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="juz-accordion-arrow" style="transition:transform 0.2s;display:inline-block;transform:${isJuzCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'};">▼</span>
                    <strong style="font-size:0.92rem;color:var(--primary-medium);">الجزء ${jId}</strong>
                  </div>
                  <div>
                    ${isJuzComplete ? '<span style="font-size:0.72rem;color:#15803d;font-weight:300;background:#dcfce7;padding:3px 8px;border-radius:12px;">تم إنجاز الجزء بالكامل</span>' : `<span style="font-size:0.72rem;color:var(--text-muted);">${juzDoneSurahs} من ${surahsInJuz.length} سور مكتملة</span>`}
                  </div>
                </div>

                <div class="juz-accordion-body ${isJuzCollapsed ? 'collapsed' : ''}" id="juzBody-${jId}">
                  ${surahsInJuz.length === 0 ? '<p style="font-size:0.75rem;color:var(--text-muted);margin:0;">لا توجد سور مشمولة في هذا الجزء</p>' : ''}
                  
                  ${surahsInJuz.map(s => {
          const donePagesInSurah = Object.values(s.pages).filter(v => v === true).length;
          const totalPagesInSurah = s.pagesCount;
          const isSurahCollapsed = window.urgentExamAccordionState['surah-' + s.id] === true;

          return `
                      <div class="surah-accordion-card ${s.checked ? 'surah-done-card' : ''}">
                        <div class="surah-accordion-header" data-surah="${s.id}">
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <span class="surah-accordion-arrow" style="transition:transform 0.2s;display:inline-block;transform:${isSurahCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'};">▼</span>
                            <input type="checkbox" class="exam-surah-check" data-surah="${s.id}" ${s.checked ? 'checked' : ''} onclick="event.stopPropagation();" />
                            <strong style="font-size:0.86rem;color:var(--text-main);">${s.id}. سورة ${esc(s.name)}</strong>
                            <span style="font-size:0.72rem;color:var(--text-muted);">(${totalPagesInSurah} ${totalPagesInSurah === 1 ? 'وجه' : 'أوجه'})</span>
                          </div>

                          <div style="display:flex;align-items:center;gap:6px;">
                            ${s.checked ? '<span class="badge-done" style="background:#15803d;color:#ffffff;padding:2px 8px;border-radius:12px;font-size:0.7rem;font-weight:300;">تم الإنجاز</span>' : `<span style="font-size:0.72rem;color:var(--text-muted);">${donePagesInSurah} من ${totalPagesInSurah} وجه</span>`}
                          </div>
                        </div>

                        <div class="surah-accordion-body ${isSurahCollapsed ? 'collapsed' : ''}" id="surahBody-${s.id}">
                          <div style="margin-bottom:10px;">
                            <div style="font-size:0.76rem;font-weight:300;color:var(--primary-medium);margin-bottom:8px;">
                              أوجه / صفحات سورة ${esc(s.name)}:
                            </div>
                            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(130px, 1fr));gap:6px;">
                              ${Object.keys(s.pages).map(pIdx => renderExamPageTileHtml(s, pIdx)).join('')}
                            </div>
                          </div>
                        </div>
                      </div>
                    `;
        }).join('')}
                </div>
              </div>
            `;
      }).join('')}
        </div>
      </div>
    `;

      container.innerHTML = `
      <div style="background:var(--primary-subtle);border:1px solid var(--border-light);border-radius:var(--radius-sm);padding:14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <div>
            <strong style="color:var(--primary-medium);font-size:0.95rem;">خطة المراجعة: سورة ${esc(plan.fromSurahName)} إلى ${esc(plan.toSurahName)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
              الفترة: من ${esc(plan.startDate)} إلى ${esc(plan.endDate)}
            </div>
          </div>
          <span style="font-size:1.1rem;font-weight:400;color:var(--primary-medium);">${percent}%</span>
        </div>
        <div class="surah-bar-outer" style="height:10px;margin:6px 0 10px;">
          <div class="surah-bar-fill" style="width:${percent}%;"></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span style="font-size:0.75rem;color:var(--text-main);">إنجاز الأوجه: ${completedPagesCount} من ${totalPagesCount} وجه</span>
        </div>
      </div>

      ${listSectionHtml}

      <div style="background:var(--bg-subtle);border:1px dashed var(--border-color);border-radius:var(--radius-sm);padding:14px;margin-top:16px;">
        <h4 style="font-size:0.88rem;font-weight:400;color:var(--primary-medium);margin-bottom:8px;">
          تقرير ملخص الاختبار الختامي
        </h4>
        <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px;">
          ملخص إنجاز الأوجه والسور قبيل دخول الاختبار:
        </p>

        <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.78rem;color:var(--text-main);padding-top:6px;border-top:1px solid var(--border-light);">
          <span>نسبة إنجاز الأوجه: <strong>${percent}%</strong></span>
          <span>الحالة: <strong>${percent === 100 ? 'مكتملة جاهزة للإختبار' : 'جارية للمراجعة'}</strong></span>
        </div>
      </div>
    `;

      // Bind Juz / Day Accordion Header Toggles
      container.querySelectorAll('.juz-accordion-header').forEach(hdr => {
        hdr.addEventListener('click', (e) => {
          if (e.target.tagName === 'INPUT') return;
          const dId = hdr.getAttribute('data-day');
          const jId = hdr.getAttribute('data-juz');
          const stateKey = dId ? ('day-' + dId) : ('juz-' + jId);
          const bodySelector = dId ? `#dayBody-${dId}` : `#juzBody-${jId}`;
          window.urgentExamAccordionState[stateKey] = !window.urgentExamAccordionState[stateKey];
          const bodyEl = container.querySelector(bodySelector);
          const arrowEl = hdr.querySelector('.juz-accordion-arrow');
          if (bodyEl) bodyEl.classList.toggle('collapsed');
          if (arrowEl) arrowEl.style.transform = window.urgentExamAccordionState[stateKey] ? 'rotate(-90deg)' : 'rotate(0deg)';
        });
      });

      // Bind Surah Accordion Header Toggles
      container.querySelectorAll('.surah-accordion-header').forEach(hdr => {
        hdr.addEventListener('click', (e) => {
          if (e.target.tagName === 'INPUT') return;
          const dsKey = hdr.getAttribute('data-day-surah');
          const sId = hdr.getAttribute('data-surah');
          const stateKey = dsKey ? ('day-surah-' + dsKey) : ('surah-' + sId);
          const bodySelector = dsKey ? `#daySurahBody-${dsKey}` : `#surahBody-${sId}`;
          window.urgentExamAccordionState[stateKey] = !window.urgentExamAccordionState[stateKey];
          const bodyEl = container.querySelector(bodySelector);
          const arrowEl = hdr.querySelector('.surah-accordion-arrow');
          if (bodyEl) bodyEl.classList.toggle('collapsed');
          if (arrowEl) arrowEl.style.transform = window.urgentExamAccordionState[stateKey] ? 'rotate(-90deg)' : 'rotate(0deg)';
        });
      });

      // Bind Page Checkboxes Change
      container.querySelectorAll('.exam-page-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
          const sId = e.target.getAttribute('data-surah');
          const pIdx = e.target.getAttribute('data-page');
          const s = plan.surahs[sId];
          if (s && s.pages) {
            s.pages[pIdx] = e.target.checked;
            recalcUrgentExamSurahAndJuz(plan, surahKeys, sId);
            persistState();
            renderUrgentExamModal();
          }
        });
      });

      // Bind Full Surah Checkbox Direct Toggle (Juz view)
      container.querySelectorAll('.exam-surah-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
          const sId = e.target.getAttribute('data-surah');
          const s = plan.surahs[sId];
          if (s) {
            if (s.pages) {
              Object.keys(s.pages).forEach(pIdx => {
                s.pages[pIdx] = e.target.checked;
              });
            }
            recalcUrgentExamSurahAndJuz(plan, surahKeys, sId);
            persistState();
            renderUrgentExamModal();
          }
        });
      });

      // Bind Day-scoped Surah Checkbox Toggle (Day-split view)
      container.querySelectorAll('.exam-day-surah-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
          const sId = e.target.getAttribute('data-surah');
          const pagesList = (e.target.getAttribute('data-pages') || '').split(',').filter(Boolean);
          const s = plan.surahs[sId];
          if (s && s.pages) {
            pagesList.forEach(pIdx => {
              s.pages[pIdx] = e.target.checked;
            });
            recalcUrgentExamSurahAndJuz(plan, surahKeys, sId);
            persistState();
            renderUrgentExamModal();
          }
        });
      });

      // Bind Full Day Checkbox Toggle (Day-split view)
      if (dayPlan) {
        container.querySelectorAll('.exam-day-check').forEach(chk => {
          chk.addEventListener('change', (e) => {
            const dId = parseInt(e.target.getAttribute('data-day'), 10);
            const bucket = dayPlan.buckets.find(b => b.dayNum === dId);
            if (!bucket) return;
            const touchedSurahs = new Set();
            bucket.faces.forEach(f => {
              const s = plan.surahs[f.surah.id];
              if (s && s.pages) {
                s.pages[f.pIdx] = e.target.checked;
                touchedSurahs.add(String(s.id));
              }
            });
            touchedSurahs.forEach(sId => recalcUrgentExamSurahAndJuz(plan, surahKeys, sId));
            persistState();
            renderUrgentExamModal();
          });
        });
      }

      container.querySelectorAll('.difficulty-badge-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          triggerHaptic(15);
          const sId = btn.getAttribute('data-surah');
          const diff = btn.getAttribute('data-diff');
          plan.surahs[sId].difficulty = plan.surahs[sId].difficulty === diff ? '' : diff;
          persistState();
          renderUrgentExamModal();
        });
      });

      container.querySelectorAll('.exam-hard-pages-input').forEach(inp => {
        inp.addEventListener('change', (e) => {
          const sId = inp.getAttribute('data-surah');
          plan.surahs[sId].hardPages = e.target.value.trim();
          persistState();
          renderUrgentExamModal();
        });
      });

      // pdfBtn removed upon request
    } catch (err) {
      console.error('Error in renderUrgentExamModal:', err);
    }
  }
  window.renderUrgentExamModal = renderUrgentExamModal;

  function downloadUrgentExamReportPDF() {
    const plan = AppState.urgentExamPlan;
    if (!plan || !plan.surahs) return;

    const fromId = parseInt(plan.fromSurahId) || 1;
    const toId = parseInt(plan.toSurahId) || 114;
    const surahKeys = Object.keys(plan.surahs)
      .map(k => parseInt(k, 10))
      .filter(id => id >= fromId && id <= toId)
      .sort((a, b) => a - b)
      .map(String);

    let totalPagesCount = 0;
    let completedPagesCount = 0;

    surahKeys.forEach(k => {
      const s = plan.surahs[k];
      if (s.pages) {
        const pKeys = Object.keys(s.pages);
        totalPagesCount += pKeys.length;
        pKeys.forEach(p => {
          if (s.pages[p]) completedPagesCount++;
        });
      }
    });

    const percent = totalPagesCount > 0 ? Math.round((completedPagesCount / totalPagesCount) * 100) : 0;
    const hardSurahs = surahKeys.filter(k => plan.surahs[k].difficulty === 'hard' || (plan.surahs[k].hardPages && plan.surahs[k].hardPages.trim() !== ''));

    const hardListHtml = hardSurahs.length > 0 ? hardSurahs.map(k => {
      const s = plan.surahs[k];
      return `<li style="margin-bottom:4px;color:#991b1b;font-weight:400;">سورة ${esc(s.name)}: ${s.hardPages ? esc(s.hardPages) : 'صعبة (تحتاج إعادة نظر)'}</li>`;
    }).join('') : '<li style="color:#15803d;">لا توجد أوجه أو سور صعبة محددة.</li>';

    const surahRowsHtml = surahKeys.map(k => {
      const s = plan.surahs[k];
      const diffText = s.difficulty === 'easy' ? 'سهلة' : (s.difficulty === 'hard' ? 'صعبة' : 'عادي');
      const donePages = s.pages ? Object.values(s.pages).filter(v => v === true).length : 0;
      const totalPages = s.pagesCount || 1;
      return `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${s.id}</td>
          <td style="padding:8px;border:1px solid #ddd;font-weight:400;text-align:center;">سورة ${esc(s.name)}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${s.verses} آية</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${donePages} من ${totalPages} وجه ${s.checked ? '' : ''}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${diffText}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${esc(s.hardPages || '-')}</td>
        </tr>
      `;
    }).join('');

    const dailySplitPdfHtml = plan.splitByDays ? (() => {
      const dp = buildUrgentExamDayBuckets(plan, surahKeys);
      const dayRows = dp.buckets.map(b => {
        const summaryText = b.surahGroups.map(sg => {
          const fP = sg.pages[0], lP = sg.pages[sg.pages.length - 1];
          return `سورة ${esc(sg.surah.name)} (${fP === lP ? `وجه ${fP}` : `أوجه ${fP} - ${lP}`})`;
        }).join(' + ');
        const doneFaces = b.faces.filter(f => !!(plan.surahs[f.surah.id] && plan.surahs[f.surah.id].pages[f.pIdx])).length;
        return `
          <tr>
            <td style="padding:8px;border:1px solid #ddd;font-weight:400;text-align:center;">اليوم ${b.dayNum} - ${esc(b.dateLabel)}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">${summaryText}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:center;">${doneFaces} من ${b.faces.length} وجه</td>
          </tr>
        `;
      }).join('');
      return `
        <h3 style="color: #0f3d2e; font-size: 14px; margin-bottom: 8px;">توزيع خطة المراجعة حسب الأيام (${formatArabicDays(dp.buckets.length)}):</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px;">
          <thead>
            <tr style="background-color: #0f3d2e; color: #ffffff;">
              <th style="padding: 8px; border: 1px solid #0f3d2e;">اليوم</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">المقرر لليوم</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">الإنجاز</th>
            </tr>
          </thead>
          <tbody>
            ${dayRows}
          </tbody>
        </table>
      `;
    })() : '';

    const reportHtml = `
      <div style="font-family:'IBM Plex Sans Arabic', Arial, sans-serif;direction:rtl;color:#13241e;padding:10px;">
        <div style="text-align: center; border-bottom: 2px solid #0f3d2e; padding-bottom: 12px; margin-bottom: 20px;">
          <h1 style="color: #0d3829; font-size: 22px; margin-bottom: 4px;">منصة سراج | نظام متابعة المحفوظ القرآني</h1>
          <h2 style="color: #9a6b1f; font-size: 18px; margin: 0;">تقرير خطة المراجعة المستعجلة للإختبار</h2>
          <p style="font-size: 12px; color: #6b8277; margin-top: 6px;">
            النطاق: من سورة ${esc(plan.fromSurahName)} إلى ${esc(plan.toSurahName)} | الفترة: من ${esc(plan.startDate)} إلى ${esc(plan.endDate)}
          </p>
        </div>

        <div style="display: flex; justify-content: space-around; background: #f0fdf9; border: 1px solid #0d9488; border-radius: 8px; padding: 12px; margin-bottom: 20px; text-align: center;">
          <div><strong style="font-size: 18px; color: #0f3d2e;">${percent}%</strong><div style="font-size: 11px; color: #4b6358;">نسبة إنجاز الأوجه</div></div>
          <div><strong style="font-size: 18px; color: #0f3d2e;">${completedPagesCount} من ${totalPagesCount}</strong><div style="font-size: 11px; color: #4b6358;">الأوجه المكتملة</div></div>
          <div><strong style="font-size: 18px; color: #0f3d2e;">${hardSurahs.length}</strong><div style="font-size: 11px; color: #4b6358;">أوجه/سور صعبة</div></div>
        </div>

        <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:6px;padding:12px;margin-bottom:20px;">
          <h3 style="color:#991b1b;font-size:14px;margin-top:0;margin-bottom:8px;">الأوجه والسور الصعبة المحددة لمراجعتها قبل الاختبار:</h3>
          <ul style="margin:0;padding-right:20px;font-size:12px;">
            ${hardListHtml}
          </ul>
        </div>

        ${dailySplitPdfHtml}

        <h3 style="color: #0f3d2e; font-size: 14px; margin-bottom: 8px;">جدول تتبع السور والأوجه المشمولة:</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px;">
          <thead>
            <tr style="background-color: #0f3d2e; color: #ffffff;">
              <th style="padding: 8px; border: 1px solid #0f3d2e;">#</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">السورة</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">الآيات</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">الأوجه المنجزة</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">التقييم</th>
              <th style="padding: 8px; border: 1px solid #0f3d2e;">الأوجه الصعبة</th>
            </tr>
          </thead>
          <tbody>
            ${surahRowsHtml}
          </tbody>
        </table>

        <div style="margin-top: 30px; text-align: center; font-size: 11px; color: #6b8277; border-top: 1px solid #eee; padding-top: 10px;">
          تم استخراج هذا التقرير تلقائياً من منصة سراج الرقمية للمحفوظ القرآني | تاريخ التصدير: ${new Date().toLocaleDateString('ar-SA')}
        </div>
      </div>
    `;

    generatePdfFromHtml(reportHtml, `تقرير_المراجعة_المستعجلة_${getTodayDateString()}.pdf`, `من سورة ${plan.fromSurahName} إلى ${plan.toSurahName}`);
  }

  window.populateExamSurahSelects = populateExamSurahSelects;
  window.renderUrgentExamModal = renderUrgentExamModal;
  window.openUrgentExamModal = openUrgentExamModal;
  window.closeUrgentExamModal = closeUrgentExamModal;
  window.renderTenDayScheduleTable = renderTenDayScheduleTable;
  window.renderWeeklyScheduleView = renderWeeklyScheduleView;

  // ---------- تسجيل الدخول / التسجيل ----------
  function setAuthState(st) {
    document.body.classList.remove('auth-loading', 'auth-out', 'auth-in');
    document.body.classList.add('auth-' + st);
  }
  function showAuthError(msg) { const el = $('authError'); el.hidden = !msg; el.textContent = msg || ''; }
  function authMessage(err) {
    if (!err) return 'ما قدرنا نسجّل دخولك الحين، جرّب بعد شوي.';
    if (typeof err === 'string') return err;
    const map = {
      'auth/network-request-failed': 'ما في اتصال بالإنترنت، شيك على الشبكة وجرّب مرة ثانية.',
      'auth/unauthorized-domain': 'هذا النطاق غير مصرح به في إعدادات فايربيس. أضفه في Authorized Domains.',
      'auth/operation-not-allowed': 'تسجيل الدخول عبر جوجل غير مفعّل في لوحة فايربيس.',
      'auth/account-exists-with-different-credential': 'عندك حساب بنفس الإيميل بطريقة دخول ثانية.',
      'auth/too-many-requests': 'محاولات كثيرة ورا بعض، انتظر شوي وجرّب.',
      'auth/popup-blocked': 'المتصفح منع نافذة تسجيل الدخول، اسمح للنوافذ المنبثقة وجرّب ثاني.',
      'auth/operation-not-supported-in-this-environment': 'هنا ما نقدر نفتح نافذة تسجيل الدخول بحساب جوجل.',
      'auth/cancelled-popup-request': '',
      'auth/popup-closed-by-user': ''
    };
    if (err.code && map[err.code] !== undefined) {
      return map[err.code];
    }
    const rawMsg = err.message || err.code || '';
    if (rawMsg.startsWith('تعذر') || rawMsg.startsWith('مكتبة') || rawMsg.startsWith('خطأ')) {
      return rawMsg;
    }
    return `ما قدرنا نسجّل الدخول: ${rawMsg}`;
  }
  function setAuthMode(mode) {
    $('tabLogin').classList.toggle('active', mode === 'login');
    $('tabSignup').classList.toggle('active', mode === 'signup');
    $('tabLogin').setAttribute('aria-selected', String(mode === 'login'));
    $('tabSignup').setAttribute('aria-selected', String(mode === 'signup'));
    $('panelLogin').style.display = mode === 'login' ? '' : 'none';
    $('panelSignup').style.display = mode === 'signup' ? '' : 'none';
    showAuthError('');
    authMode = mode;
  }
  let authMode = 'login';

  async function doGoogle(btn) {
    showAuthError(''); btn.disabled = true;
    try {
      localStorage.removeItem('quran_explicit_sign_out');
      const r = await window.quranStorage.signInWithGoogle();
      if (!r || !r.user) return;
      localStorage.setItem('quran_auth_cached', 'true');
      if (r.isNewUser) {
        sessionStorage.setItem('seraj_is_new_signup', 'true');
        localStorage.setItem('seraj_is_new_user_login', 'true');
      } else {
        localStorage.setItem('seraj_onboarding_completed', 'true');
        if (r.user && r.user.uid) {
          localStorage.setItem('seraj_onboarding_completed_' + r.user.uid, 'true');
        }
      }
      showToast(authMode === 'signup'
        ? (r.isNewUser ? 'تم، سوّينا حسابك الجديد' : 'عندك حساب من أول، سجّلنا دخولك')
        : (r.isNewUser ? 'تم، سوّينا لك حساب جديد' : 'حيّاك، سجّلنا دخولك'));
    } catch (e) {
      console.error('خطأ في تسجيل الدخول عبر Google:', e);
      const isUserCancel = e.code === 'auth/popup-closed-by-user' ||
        e.code === 'auth/cancelled-popup-request' ||
        (e.message && (e.message.includes('cancel') || e.message.includes('Cancel') || e.message.includes('16:')));
      if (!isUserCancel) showAuthError(authMessage(e));
    } finally { btn.disabled = false; }
  }

  function attachAuthListeners() {
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setAuthMode(b.dataset.mode)));
    $('googleSignInBtn').addEventListener('click', (e) => doGoogle(e.currentTarget));
    $('googleSignUpBtn').addEventListener('click', (e) => doGoogle(e.currentTarget));
    const manualSyncBtn = $('manualSyncBtn');
    if (manualSyncBtn) {
      manualSyncBtn.addEventListener('click', async () => {
        triggerHaptic(15);
        const icon = $('manualSyncIcon');
        const text = $('manualSyncBtnText');
        if (icon) icon.classList.add('spinning');
        if (text) text.textContent = 'جاري المزامنة...';
        showToast('جاري المزامنة السحابية...');
        if (window.quranStorage && typeof window.quranStorage.syncWithCloud === 'function') {
          const res = await window.quranStorage.syncWithCloud(true);
          if (icon) icon.classList.remove('spinning');
          if (text) text.textContent = 'مزامنة الآن';
          if (res.success) {
            showToast(res.message || 'تم، زامنا بياناتك مع السحابة');
          } else {
            showToast(res.message || 'ما قدرنا نزامن مع السحابة الحين');
          }
        }
      });
    }

    const loginPromptBtn = $('accountLoginPromptBtn');
    if (loginPromptBtn) {
      loginPromptBtn.addEventListener('click', () => {
        triggerHaptic(20);
        setAuthState('out');
      });
    }

    window.addEventListener('seraj:sync-status', (e) => {
      const { status } = e.detail || {};
      const textEl = $('syncStatusText');
      const dotEl = $('syncStatusIndicator');
      if (!textEl || !dotEl) return;
      if (status === 'syncing') {
        dotEl.style.background = '#3b82f6';
        textEl.textContent = 'جاري الاتصال والمزامنة...';
      } else if (status === 'synced') {
        dotEl.style.background = '#10b981';
        textEl.textContent = 'المزامنة السحابية: متصل ومحدّث تلقائياً';
      } else if (status === 'offline') {
        dotEl.style.background = '#94a3b8';
        textEl.textContent = 'وضع زائر محلي (أوفلاين)';
      } else if (status === 'error') {
        dotEl.style.background = '#ef4444';
        textEl.textContent = 'ما قدرنا نوصل للسحابة، شيك على النت';
      }
    });

    $('signOutBtn').addEventListener('click', async () => {
      triggerHaptic(20);
      const isGuest = localStorage.getItem('quran_is_guest') === 'true' || !window.quranStorage || !window.quranStorage.uid || window.quranStorage.uid === 'guest_user';
      localStorage.removeItem('quran_is_guest');
      localStorage.removeItem('quran_auth_cached');
      localStorage.removeItem('quran_cached_uid');
      if (!isGuest) {
        localStorage.setItem('quran_explicit_sign_out', 'true');
        await window.quranStorage.signOut();
      }
      resetState();
      renderAll();
      renderAccount(null);
      setAuthState('out');
    });
    document.querySelectorAll('.guest-login-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        triggerHaptic(20);
        localStorage.removeItem('quran_explicit_sign_out');
        localStorage.setItem('quran_is_guest', 'true');
        const svc = window.quranStorage || { getLocalData: () => null, saveToCloud: () => { }, uid: null };
        svc.uid = 'guest_user';
        resetState();
        const localData = svc.getLocalData();
        if (localData) applyPayload(localData);
        renderAll();
        populateSettingsForm();
        setAuthState('in');
        const isFirstGuestEver = !localStorage.getItem('quran_guest_has_visited') && !localStorage.getItem('seraj_onboarding_completed') && !localStorage.getItem('tibyan_user_profile') && !svc.getLocalData();
        localStorage.setItem('quran_guest_has_visited', 'true');
        if (isFirstGuestEver) {
          sessionStorage.setItem('seraj_is_new_signup', 'true');
          if (window.SerajOnboarding && typeof window.SerajOnboarding.checkAndLaunch === 'function') {
            setTimeout(() => window.SerajOnboarding.checkAndLaunch(true), 600);
          }
        } else {
          localStorage.setItem('seraj_onboarding_completed', 'true');
        }
        showToast('حيّاك، دخلت كزائر');
      });
    });
  }

  // ---------- توثيق الإنجاز ومشاركته ----------
  let currentSnapshotBlob = null;
  let currentSnapshotDataUrl = null;

  function drawDocSnapshotNativeCanvas(data) {
    const scale = 2;
    const width = 480 * scale;
    const height = 560 * scale;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    function drawRoundedRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.lineTo(x + w - r, y);
      c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r);
      c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.closePath();
    }

    // Background Gradient
    const bgGradient = ctx.createLinearGradient(0, 0, 0, height);
    bgGradient.addColorStop(0, '#0b1511');
    bgGradient.addColorStop(1, '#08100d');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // Outer border container
    ctx.strokeStyle = '#0d9488';
    ctx.lineWidth = 3 * scale;
    drawRoundedRect(ctx, 12 * scale, 12 * scale, width - 24 * scale, height - 24 * scale, 16 * scale);
    ctx.stroke();

    // Header Title
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `${20 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText('منصة سراج | توثيق الإنجاز اليومي ', width / 2, 52 * scale);

    // Date
    ctx.fillStyle = '#9ca3af';
    ctx.font = `${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`تاريخ التوثيق: ${data.dateStr}`, width / 2, 78 * scale);

    // Separator Line
    ctx.strokeStyle = '#0d9488';
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(32 * scale, 95 * scale);
    ctx.lineTo(width - 32 * scale, 95 * scale);
    ctx.stroke();

    // Card 1: Surah Progress
    ctx.fillStyle = '#13241e';
    ctx.strokeStyle = '#1f3a30';
    ctx.lineWidth = 1 * scale;
    drawRoundedRect(ctx, 24 * scale, 110 * scale, width - 48 * scale, 120 * scale, 10 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9ca3af';
    ctx.font = `${12 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText('السورة المقررة الحالية:', width - 40 * scale, 134 * scale);

    ctx.fillStyle = '#fbbf24';
    ctx.font = `${18 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`سورة ${data.surahName}`, width - 40 * scale, 162 * scale);

    ctx.fillStyle = '#e5e7eb';
    ctx.font = `${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`تم حفظ ${data.currentVerse} من ${data.totalVerses} آية (${data.surahPercent}%)`, width - 40 * scale, 186 * scale);

    // Progress Bar
    const pbX = 40 * scale;
    const pbY = 198 * scale;
    const pbW = width - 80 * scale;
    const pbH = 8 * scale;

    ctx.fillStyle = '#1f3a30';
    drawRoundedRect(ctx, pbX, pbY, pbW, pbH, 4 * scale);
    ctx.fill();

    if (data.surahPercent > 0) {
      ctx.fillStyle = '#fbbf24';
      const fillW = Math.max(8 * scale, (pbW * Math.min(100, data.surahPercent)) / 100);
      drawRoundedRect(ctx, pbX + (pbW - fillW), pbY, fillW, pbH, 4 * scale);
      ctx.fill();
    }

    // Card 2: Reviews
    ctx.fillStyle = '#13241e';
    ctx.strokeStyle = '#1f3a30';
    ctx.lineWidth = 1 * scale;
    drawRoundedRect(ctx, 24 * scale, 245 * scale, width - 48 * scale, 125 * scale, 10 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = `300 ${14 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText('مقدار المراجعة اليومية:', width - 40 * scale, 272 * scale);

    ctx.fillStyle = '#ffffff';
    ctx.font = `${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`المراجعة القريبة: ${data.nearRev}`, width - 40 * scale, 302 * scale);

    ctx.fillStyle = data.nearCheck ? '#34d399' : '#f87171';
    ctx.font = `300 ${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(data.nearCheck ? '(تمت )' : '(لم تتم )', 40 * scale, 302 * scale);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`المراجعة البعيدة: ${data.distantRev}`, width - 40 * scale, 332 * scale);

    ctx.fillStyle = data.distantCheck ? '#34d399' : '#f87171';
    ctx.font = `300 ${13 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(data.distantCheck ? '(تمت )' : '(لم تتم )', 40 * scale, 332 * scale);

    // Card 3: Total Milestone
    ctx.fillStyle = '#0f2d23';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1 * scale;
    drawRoundedRect(ctx, 24 * scale, 385 * scale, width - 48 * scale, 60 * scale, 10 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `${14 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText('مستوى إنجاز الورد اليومي الإجمالي:', width - 40 * scale, 421 * scale);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#34d399';
    ctx.font = `${20 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText(`${data.milestonePercent}%`, 40 * scale, 423 * scale);

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b7280';
    ctx.font = `${11 * scale}px 'IBM Plex Sans Arabic', Arial, sans-serif`;
    ctx.fillText('تم التوثيق عبر منصة سراج الرقمية لتتبع المحفوظ القرآني', width / 2, 480 * scale);

    return canvas;
  }

  async function captureHomeDocumentation() {
    triggerHaptic(25);
    showToast('جاري تجهيز الصورة...');

    const targetEl = document.getElementById('view-home');
    if (!targetEl || typeof htmlToImage === 'undefined') {
      showToast('أداة التصوير مو متوفرة الحين');
      return;
    }

    const snapBtn = document.getElementById('docSnapshotBtn');
    let snapHeader = null;
    let oldDisplay = '';

    if (snapBtn && snapBtn.parentElement) {
      snapHeader = snapBtn.parentElement;
      oldDisplay = snapHeader.style.display;
      snapHeader.style.display = 'none'; // إخفاء زر التوثيق من الصورة
    }

    try {
      const dataUrl = await htmlToImage.toPng(targetEl, {
        backgroundColor: '#0c241c',
        pixelRatio: 2,
        style: {
          margin: '0',
          padding: '10px'
        }
      });

      if (snapHeader) {
        snapHeader.style.display = oldDisplay; // استرجاع زر التوثيق
      }

      currentSnapshotDataUrl = dataUrl;

      const byteString = atob(currentSnapshotDataUrl.split(',')[1]);
      const mimeString = currentSnapshotDataUrl.split(',')[0].split(':')[1].split(';')[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      currentSnapshotBlob = new Blob([ab], { type: mimeString });

      const imgEl = document.getElementById('docSnapshotImg');
      if (imgEl) imgEl.src = currentSnapshotDataUrl;

      const modal = document.getElementById('docSnapshotModal');
      if (modal) modal.hidden = false;
      showToast('تم، جهّزنا الصورة');
    } catch (e) {
      if (snapHeader) snapHeader.style.display = oldDisplay;
      console.error('Error with html-to-image:', e);
      showToast('ما قدرنا نصوّر الشاشة');
    }
  }

  async function shareDocAchievement() {
    triggerHaptic(20);
    const surahName = AppState.surahConfig ? AppState.surahConfig.name : 'البقرة';
    const verseCount = AppState.surahConfig ? AppState.surahConfig.currentVerse : 0;
    const totalVerses = AppState.surahConfig ? AppState.surahConfig.totalVerses : 286;
    const todayLog = getCurrentDailyLog();
    const cycleDay = AppState.activeCycleDay || 1;
    const current10Day = AppState.tenDaySchedule.find(item => item.day == cycleDay) || AppState.tenDaySchedule[0] || {};
    const nearRev = current10Day.nearReview || 'المقرر اليومي';
    const distantRev = current10Day.distantReview || 'المقرر اليومي';

    const shareText = `منصة سراج |  توثيق الإنجاز اليومي للقرآن الكريم
التاريخ: ${fmtDate(getTodayDateString())}
السورة المقررة: سورة ${surahName} (${verseCount} من ${totalVerses} آية)
 المراجعة القريبة: ${nearRev} (${todayLog.nearReviewCheck ? 'تمت ' : 'جارية'})
 المراجعة البعيدة: ${distantRev} (${todayLog.distantReviewCheck ? 'تمت ' : 'جارية'})
 تم استخراج التوثيق بنجاح من منصة سراج الرقمية`;

    if (currentSnapshotBlob && navigator.share && navigator.canShare) {
      try {
        const file = new File([currentSnapshotBlob], `توثيق_إنجاز_سراج_${getTodayDateString()}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'توثيق الإنجاز اليومي - منصة سراج',
            text: shareText,
            files: [file]
          });
          showToast('تمت المشاركة');
          return;
        }
      } catch (err) {
        if (err.name !== 'AbortError') console.warn('Share error:', err);
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'توثيق الإنجاز اليومي - منصة سراج',
          text: shareText
        });
        return;
      } catch (e) { }
    }

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, '_blank');
    showToast('فتحنا لك واتساب عشان تشارك التقرير');
  }

  function downloadDocImage() {
    triggerHaptic(20);
    if (!currentSnapshotDataUrl) return;
    const a = document.createElement('a');
    a.href = currentSnapshotDataUrl;
    a.download = `توثيق_إنجاز_سراج_${getTodayDateString()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('تم، حفظنا الصورة');
  }

  function renderAccount(user) {
    const greetingName = localStorage.getItem('tibyan_user_name') || (user && user.displayName ? user.displayName : 'حافظ القرآن');
    const accGreetingEl = $('accountGreetingNameText');
    if (accGreetingEl) accGreetingEl.textContent = greetingName;

    const accGreetingBtn = $('accountGreetingName');
    if (accGreetingBtn && !accGreetingBtn._hasClickListener) {
      accGreetingBtn._hasClickListener = true;
      accGreetingBtn.style.cursor = 'pointer';
      accGreetingBtn.addEventListener('click', () => {
        const cur = localStorage.getItem('tibyan_user_name') || '';
        const input = prompt('اكتب اسمك عشان نرحب فيك باليومية:', cur);
        if (input !== null) {
          const trimmed = input.trim();
          if (trimmed) {
            localStorage.setItem('tibyan_user_name', trimmed);
          } else {
            localStorage.removeItem('tibyan_user_name');
          }
          renderDateScroller();
          const curUser = window.quranStorage && window.quranStorage.auth ? window.quranStorage.auth.currentUser : null;
          renderAccount(curUser);
          showToast('تم، حدّثنا اسمك');
        }
      });
    }

    const accName = $('accountName');
    const accEmail = $('accountEmail');
    const img = $('accountPhoto');
    const defAvatar = $('accountDefaultAvatar');
    const initText = $('accountInitialText');

    const signOutBtn = $('signOutBtn');
    const loginPromptBtn = $('accountLoginPromptBtn');
    const manualSyncBtn = $('manualSyncBtn');
    const syncStatusText = $('syncStatusText');
    const syncStatusIndicator = $('syncStatusIndicator');

    if (!user) {
      if (accName) accName.textContent = 'حساب زائر محلي';
      if (accEmail) accEmail.textContent = 'وضع غير مسجل (لا تتم المزامنة بين الأجهزة)';
      if (img) img.hidden = true;
      if (defAvatar) {
        defAvatar.style.display = 'flex';
        if (initText) initText.textContent = greetingName ? greetingName.replace(/^يا\s+/, '').charAt(0) : 'ز';
      }
      if (signOutBtn) signOutBtn.textContent = 'تسجيل الدخول';
      if (loginPromptBtn) loginPromptBtn.style.display = 'inline-flex';
      if (manualSyncBtn) manualSyncBtn.style.display = 'none';
      if (syncStatusIndicator) syncStatusIndicator.style.background = '#f59e0b';
      if (syncStatusText) syncStatusText.textContent = 'وضع محلي (سجل الدخول بحسابك لمزامنة الأجهزة)';
      return;
    }

    if (signOutBtn) signOutBtn.textContent = 'تسجيل الخروج';
    if (loginPromptBtn) loginPromptBtn.style.display = 'none';
    if (manualSyncBtn) manualSyncBtn.style.display = 'inline-flex';
    if (syncStatusIndicator) syncStatusIndicator.style.background = '#10b981';
    if (syncStatusText) syncStatusText.textContent = 'المزامنة السحابية: متصل ومحدث تلقائياً';

    if (accName) accName.textContent = user.displayName || 'مستخدم سراج';
    if (accEmail) accEmail.textContent = user.email || '';

    if (user.photoURL && img) {
      img.src = user.photoURL;
      img.hidden = false;
      if (defAvatar) defAvatar.style.display = 'none';
    } else {
      if (img) img.hidden = true;
      if (defAvatar) {
        defAvatar.style.display = 'flex';
        if (initText) {
          const nameToUse = user.displayName || greetingName || 'S';
          initText.textContent = nameToUse.charAt(0).toUpperCase();
        }
      }
    }
  }

  async function handleAuth(user) {
    const svc = window.quranStorage || { getLocalData: () => null, saveToCloud: () => { }, uid: null };
    if (!user) {
      const isExplicitSignOut = localStorage.getItem('quran_explicit_sign_out') === 'true';
      const isGuest = localStorage.getItem('quran_is_guest') === 'true';
      const hasLocalData = !!svc.getLocalData() || !!localStorage.getItem('quran_memorization_data_v1') || !!localStorage.getItem('tibyan_mushaf_page') || !!localStorage.getItem('tibyan_user_name');

      if (!isExplicitSignOut && (isGuest || hasLocalData)) {
        svc.uid = 'guest_user';
        localStorage.setItem('quran_is_guest', 'true');
        resetState();
        const localData = svc.getLocalData();
        if (localData) applyPayload(localData);
        renderAll();
        populateSettingsForm();
        setAuthState('in');
        const isNewUserSignup = sessionStorage.getItem('seraj_is_new_signup') === 'true' || localStorage.getItem('seraj_is_new_user_login') === 'true';
        if (isNewUserSignup && window.SerajOnboarding && typeof window.SerajOnboarding.checkAndLaunch === 'function') {
          setTimeout(() => window.SerajOnboarding.checkAndLaunch(true), 600);
        }
        return;
      }
      if (svc && typeof svc.stopSync === 'function') svc.stopSync();
      resetState();
      renderAll();
      populateSettingsForm();
      setAuthState('out');
      return;
    }
    localStorage.removeItem('quran_explicit_sign_out');
    localStorage.removeItem('quran_is_guest');
    localStorage.setItem('quran_auth_cached', 'true');
    localStorage.setItem('quran_cached_uid', user.uid);
    svc.startSync(user);
    resetState();
    const localData = svc.getLocalData();
    if (localData) applyPayload(localData);
    svc.onCloudUpdateCallback = (payload) => {
      try {
        applyPayload(payload);
      } catch (err) {
        console.error('Error applying cloud payload:', err);
      }

      // 1. إعادة رسم الصفحة الرئيسية فوراً
      try {
        renderAll();
      } catch (err) {
        console.error('Error in renderAll on cloud update:', err);
      }
      try {
        populateSettingsForm();
      } catch (err) {
        console.error('Error in populateSettingsForm on cloud update:', err);
      }
      try {
        if (typeof window.renderTasksCustomizerSubpage === 'function') {
          window.renderTasksCustomizerSubpage();
        }
      } catch (err) {
        console.error('Error in renderTasksCustomizerSubpage on cloud update:', err);
      }

      // 2. إعادة رسم صفحة الأدوات / التثبيت فوراً دون الحاجة لإعادة تشغيل التطبيق
      try {
        if (typeof window.renderQuarterConsolidationUI === 'function') {
          window.renderQuarterConsolidationUI();
        }
      } catch (err) {
        console.error('Error in renderQuarterConsolidationUI on cloud update:', err);
      }
      try {
        if (typeof renderUrgentExamModal === 'function') {
          renderUrgentExamModal();
        }
      } catch (err) {
        console.error('Error in renderUrgentExamModal on cloud update:', err);
      }
    };
    svc.beginRealtime();
    renderAccount(user);
    populateSettingsForm();
    renderAll();
    setAuthState('in');


    // جلب فوري من الخادم لضمان أحدث نسخة من الهاتف أو التابلت فوراً
    setTimeout(() => {
      if (svc && typeof svc.syncWithCloud === 'function') {
        svc.syncWithCloud();
      }
    }, 300);
  }


  function updateNetworkStatus() {
    const badge = document.getElementById('connectionStatusBadge');
    const textEl = document.getElementById('connectionStatusText');
    if (!badge || !textEl) return;

    const isOnline = navigator.onLine;
    const text = isOnline ? 'متصل بالإنترنت' : 'غير متصل (أوفلاين)';
    badge.className = isOnline ? 'network-status-badge online' : 'network-status-badge offline';
    badge.title = text;
    badge.setAttribute('aria-label', text);
    textEl.textContent = text;
  }

  window.addEventListener('online', async () => {
    updateNetworkStatus();
    showToast('رجع النت، جاري المزامنة...');
    if (window.quranStorage && typeof window.quranStorage.syncWithCloud === 'function') {
      await window.quranStorage.syncWithCloud();
    }
  });

  // مزامنة تلقائية فورية وفحص تغير اليوم عند فتح شاشة التابلت أو العودة للتطبيق
  let _lastSeenCalendarDate = getTodayDateString();
  function handleAppDateRollover() {
    const todayNow = getTodayDateString();
    let rolled = false;
    if (todayNow !== _lastSeenCalendarDate) {
      if (AppState.selectedDate === _lastSeenCalendarDate) {
        AppState.selectedDate = todayNow;
        rolled = true;
      }
      _lastSeenCalendarDate = todayNow;
    }
    const transitioned = (typeof syncDailyPhaseTransitions === 'function') ? syncDailyPhaseTransitions() : false;
    if (rolled || transitioned) {
      renderAll();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      handleAppDateRollover();
      if (window.quranStorage && typeof window.quranStorage.syncWithCloud === 'function') {
        window.quranStorage.syncWithCloud();
      }
    }
  });

  window.addEventListener('focus', () => {
    handleAppDateRollover();
    if (window.quranStorage && typeof window.quranStorage.syncWithCloud === 'function') {
      window.quranStorage.syncWithCloud();
    }
  });

  window.addEventListener('offline', () => {
    updateNetworkStatus();
    showToast('أنت الحين بدون إنترنت');
  });

  function initDashboard() {
    if (typeof checkAutoDayTransitions === 'function') {
      checkAutoDayTransitions(AppState.selectedDate);
    }
    populateSettingsForm();
    if (typeof initUnifiedPlanSettings === 'function') initUnifiedPlanSettings();
    renderAll();
  }
  window.initDashboard = initDashboard;

  // --- INITIALIZATION ---
  window.addEventListener('DOMContentLoaded', async () => {
    populateSurahSelectDropdown();
    updateNetworkStatus();
    const connBtn = document.getElementById('connectionStatusBadge');
    if (connBtn) {
      connBtn.addEventListener('click', () => {
        triggerHaptic(15);
        updateNetworkStatus();
        if (navigator.onLine) {
          showToast('متصل بالإنترنت، بياناتك تنحفظ وتتزامن تلقائياً');
        } else {
          showToast('وضع أوفلاين، كل بياناتك محفوظة بأمان على جهازك');
        }
      });
    }
    attachEventListeners();
    attachExtraListeners();
    attachAuthListeners();
    resetState();
    initDashboard();

    const svc = window.quranStorage || { getLocalData: () => null, saveToCloud: () => { }, uid: null };
    const isExplicitSignOut = localStorage.getItem('quran_explicit_sign_out') === 'true';
    const isGuest = localStorage.getItem('quran_is_guest') === 'true';
    const cachedUid = localStorage.getItem('quran_cached_uid');
    const hasLocalData = !!svc.getLocalData() || !!localStorage.getItem('quran_memorization_data_v1') || !!localStorage.getItem('tibyan_mushaf_page') || !!localStorage.getItem('tibyan_user_name');
    const hasCachedAuth = localStorage.getItem('quran_auth_cached') === 'true';

    if (cachedUid && cachedUid !== 'guest_user') {
      svc.uid = cachedUid;
    }

    if (!isExplicitSignOut && (isGuest || hasLocalData || hasCachedAuth)) {
      if (isGuest || (!hasCachedAuth && hasLocalData)) {
        if (!svc.uid) svc.uid = 'guest_user';
      }
      const cachedData = svc.getLocalData();
      if (cachedData) applyPayload(cachedData);
      initDashboard();
      setAuthState('in');

    }

    if (!navigator.onLine) {
      if (!svc.uid) svc.uid = 'guest_user';
      const cachedData = svc.getLocalData();
      if (cachedData) {
        resetState();
        applyPayload(cachedData);
        initDashboard();
        setAuthState('in');

        showToast('وضع أوفلاين، حمّلنا بياناتك المحفوظة على جهازك');
        return;
      }
    }

    const init = (svc && typeof svc.initFirebase === 'function')
      ? await svc.initFirebase()
      : { success: false, message: 'Firebase service unavailable' };

    if (!init.success) {
      if (!isExplicitSignOut && (isGuest || hasLocalData || hasCachedAuth)) {
        if (!svc.uid) svc.uid = 'guest_user';
        resetState();
        const data = (svc && typeof svc.getLocalData === 'function') ? svc.getLocalData() : null;
        if (data) applyPayload(data);
        initDashboard();
        setAuthState('in');

      } else {
        setAuthState('out');
        showAuthError(init.message);
      }
      return;
    }
    if (svc && typeof svc.onAuthChanged === 'function') {
      svc.onAuthChanged(handleAuth);
    }
  });


  // --- UNIFIED PLAN & REVIEW SETTINGS MODULE ---
  const QURAN_JUZ_NAMES = [
    "الجزء الأول (الم - البقرة)",
    "الجزء الثاني (سيقول)",
    "الجزء الثالث (تلك الرسل)",
    "الجزء الرابع (لن تنالوا)",
    "الجزء الخامس (والمحصنات)",
    "الجزء السادس (لا يحب الله)",
    "الجزء السابع (وإذا سمعوا)",
    "الجزء الثامن (ولو أننا)",
    "الجزء التاسع (قال الملأ)",
    "الجزء العاشر (واعلموا)",
    "الجزء الحادي عشر (يعتذرون)",
    "الجزء الثاني عشر (وما من دابة)",
    "الجزء الثالث عشر (وما أبرئ)",
    "الجزء الرابع عشر (ربما)",
    "الجزء الخامس عشر (سبحان)",
    "الجزء السادس عشر (قال ألم)",
    "الجزء السابع عشر (اقترب)",
    "الجزء الثامن عشر (قد أفلح)",
    "الجزء التاسع عشر (وقال الذين)",
    "الجزء العشرون (أمن خلق)",
    "الجزء الحادي والعشرون (اتل ما أوحي)",
    "الجزء الثاني والعشرون (ومن يقنت)",
    "الجزء الثالث والعشرون (وما أنزلنا)",
    "الجزء الرابع والعشرون (فمن أظلم)",
    "الجزء الخامس والعشرون (إليه يرد)",
    "الجزء السادس والعشرون (حم - الأحقاف)",
    "الجزء السابع والعشرون (قال فما خطبكم)",
    "الجزء الثامن والعشرون (قد سمع)",
    "الجزء التاسع والعشرون (تبارك)",
    "الجزء الثلاثون (عمّ)"
  ];
  window.QURAN_JUZ_NAMES = QURAN_JUZ_NAMES;


  // ======================================================
  // مصفوفات تقسيم الأنماط الأربعة للمحفوظ السابق (20 جزءاً - الناس إلى يونس)
  // ======================================================
  const REVISION_PATTERNS_20_JUZ = {
    7: [
      { day: 1, parts: 'الجزء 30 + 29 + 28', surahs: 'من الناس إلى المجادلة' },
      { day: 2, parts: 'الجزء 27 + 26 + 25', surahs: 'الحديد، الأحقاف، وصولاً للشورى والزخرف والدخان والجاثية' },
      { day: 3, parts: 'الجزء 24 + 23 + 22', surahs: 'فصلت، غافر، الزمر، ص، الصافات، يس، فاطر، سبأ، الأحزاب' },
      { day: 4, parts: 'الجزء 21 + 20 + 19', surahs: 'السجدة، لقمان، الروم، العنكبوت، القصص، النمل، الشعراء، الفرقان' },
      { day: 5, parts: 'الجزء 18 + 17 + 16', surahs: 'النور، المؤمنون، الحج، الأنبياء، مريم، طه، الكهف' },
      { day: 6, parts: 'الجزء 15 + 14 + 13', surahs: 'الإسراء، النحل، الحجر، إبراهيم، الرعد، بداية يوسف' },
      { day: 7, parts: 'الجزء 12 + 11', surahs: 'بقية يوسف، سورة هود كاملة، سورة يونس كاملة' }
    ],
    10: [
      { day: 1, parts: 'الجزء 30 + 29', surahs: 'من الناس إلى الملك' },
      { day: 2, parts: 'الجزء 28 + 27', surahs: 'من التحريم والمجادلة إلى الذاريات والحديد' },
      { day: 3, parts: 'الجزء 26 + 25', surahs: 'سورة ق، الأحقاف، إلى الجاثية والدخان والزخرف والشورى' },
      { day: 4, parts: 'الجزء 24 + 23', surahs: 'فصلت وغافر إلى الزمر وص والصافات ويس' },
      { day: 5, parts: 'الجزء 22 + 21', surahs: 'فاطر وسبأ والأحزاب إلى السجدة ولقمان والروم والعنكبوت' },
      { day: 6, parts: 'الجزء 20 + 19', surahs: 'القصص والنمل إلى الشعراء والفرقان' },
      { day: 7, parts: 'الجزء 18 + 17', surahs: 'المؤمنون والنور إلى الحج والأنبياء' },
      { day: 8, parts: 'الجزء 16 + 15', surahs: 'طه ومريم والكهف والإسراء' },
      { day: 9, parts: 'الجزء 14 + 13', surahs: 'النحل، الحجر، إبراهيم، الرعد، وأول يوسف' },
      { day: 10, parts: 'الجزء 12 + 11', surahs: 'بقية يوسف، هود كاملة، ويونس كاملة' }
    ],
    15: [
      { day: 1, parts: 'الجزء 30 + ثلث الجزء 29', surahs: 'من الناس إلى سورة المزمل' },
      { day: 2, parts: 'بقية الجزء 29 + ثلثي الجزء 28', surahs: 'من الجن والملك إلى الحشر' },
      { day: 3, parts: 'بقية الجزء 28 + سورة الحديد والواقعة والرحمن والطور', surahs: 'المجادلة، الحديد، الواقعة، الرحمن، الطور' },
      { day: 4, parts: 'النجم والقمر والذاريات + الجزء 26', surahs: 'سورة ق، الأحقاف، محمد، الفتح، الحجرات' },
      { day: 5, parts: 'الجزء 25', surahs: 'الجاثية، الدخان، الزخرف، الشورى، فصلت' },
      { day: 6, parts: 'الجزء 24', surahs: 'غافر، الزمر، بداية ص' },
      { day: 7, parts: 'الجزء 23', surahs: 'بقية ص، الصافات، يس، سبأ' },
      { day: 8, parts: 'الجزء 22 + بداية 21', surahs: 'فاطر، الأحزاب، السجدة' },
      { day: 9, parts: 'بقية الجزء 21', surahs: 'لقمان، الروم، العنكبوت، أول القصص' },
      { day: 10, parts: 'الجزء 20', surahs: 'بقية القصص، النمل، الشعراء' },
      { day: 11, parts: 'الجزء 19', surahs: 'الفرقان، المؤمنون، النور' },
      { day: 12, parts: 'الجزء 18 + 17', surahs: 'الحج، الأنبياء، طه' },
      { day: 13, parts: 'الجزء 16 + 15', surahs: 'مريم، الكهف، الإسراء' },
      { day: 14, parts: 'الجزء 14 + 13', surahs: 'النحل، الحجر، إبراهيم، الرعد' },
      { day: 15, parts: 'الجزء 12 + 11', surahs: 'يوسف، هود، يونس' }
    ],
    30: [
      { day: 1, parts: 'الجزء 30 (أول ثلثين)', surahs: 'من سورة الناس إلى سورة الانشقاق' },
      { day: 2, parts: 'بقية الجزء 30 + بداية الجزء 29', surahs: 'من سورة المطففين إلى سورة المزمل' },
      { day: 3, parts: 'بقية الجزء 29', surahs: 'من سورة الجن إلى سورة الملك' },
      { day: 4, parts: 'الجزء 28 (أول ثلثين)', surahs: 'من سورة التحريم إلى سورة الحشر' },
      { day: 5, parts: 'بقية الجزء 28 + بداية الجزء 27', surahs: 'سورة المجادلة، وسورة الحديد، والواقعة' },
      { day: 6, parts: 'بقية الجزء 27', surahs: 'سورة الرحمن، والطور، والنجم، والقمر، والذاريات' },
      { day: 7, parts: 'الجزء 26 (النصف الأول)', surahs: 'سورة ق، والحجرات، والفتح' },
      { day: 8, parts: 'بقية الجزء 26 + بداية 25', surahs: 'سورة محمد، والأحقاف، والجاثية' },
      { day: 9, parts: 'بقية الجزء 25', surahs: 'سورة الدخان، والزخرف، والشورى' },
      { day: 10, parts: 'الجزء 24 (أول ثلثين)', surahs: 'سورة فصلت، وغافر' },
      { day: 11, parts: 'بقية الجزء 24 + بداية 23', surahs: 'سورة الزمر، وبداية ص' },
      { day: 12, parts: 'بقية الجزء 23 (القسم الأول)', surahs: 'بقية سورة ص، والصافات' },
      { day: 13, parts: 'بقية الجزء 23 (القسم الثاني)', surahs: 'سورة يس، وسبأ' },
      { day: 14, parts: 'الجزء 22 (أول ثلثين)', surahs: 'سورة فاطر، والأحزاب إلى آية 50' },
      { day: 15, parts: 'بقية الجزء 22 + بداية 21', surahs: 'بقية الأحزاب، وسورة السجدة' },
      { day: 16, parts: 'بقية الجزء 21 (القسم الأول)', surahs: 'سورة لقمان، والروم' },
      { day: 17, parts: 'بقية الجزء 21 (القسم الثاني)', surahs: 'سورة العنكبوت، وبداية القصص' },
      { day: 18, parts: 'الجزء 20 (أول ثلثين)', surahs: 'بقية سورة القصص، وسورة النمل' },
      { day: 19, parts: 'بقية الجزء 20 + بداية 19', surahs: 'سورة الشعراء' },
      { day: 20, parts: 'الجزء 19 (أول ثلثين)', surahs: 'سورة الفرقان، وسورة النمل' },
      { day: 21, parts: 'بقية الجزء 19 + بداية 18', surahs: 'سورة المؤمنون، والنور إلى آية 34' },
      { day: 22, parts: 'بقية الجزء 18', surahs: 'بقية سورة النور، وسورة الحج' },
      { day: 23, parts: 'الجزء 17 (أول ثلثين)', surahs: 'سورة الأنبياء' },
      { day: 24, parts: 'بقية الجزء 17 + بداية 16', surahs: 'سورة الحج، وسورة طه' },
      { day: 25, parts: 'الجزء 16 (أول ثلثين)', surahs: 'سورة طه، ومريم' },
      { day: 26, parts: 'بقية الجزء 16 + بداية 15', surahs: 'سورة الكهف' },
      { day: 27, parts: 'الجزء 15 (أول ثلثين)', surahs: 'سورة الإسراء' },
      { day: 28, parts: 'بقية الجزء 15 + الجزء 14', surahs: 'سورة النحل، والحجر' },
      { day: 29, parts: 'الجزء 13', surahs: 'سورة إبراهيم، والرعد، وبداية يوسف' },
      { day: 30, parts: 'الجزء 12 + 11', surahs: 'بقية سورة يوسف، وهود، ويونس كاملة' }
    ]
  };

  function get20JuzRevisionSchedule(cycleDays) {
    const days = parseInt(cycleDays, 10) || 10;
    const list = REVISION_PATTERNS_20_JUZ[days] || REVISION_PATTERNS_20_JUZ[10];
    return list.map(item => {
      const hasParts25OrBelow = /(?:^|[^\d])(25|24|23|22|21|20|19|18|17|16|15|14|13|12|11)(?:[^\d]|$)/.test(item.parts);
      const displayedSurahs = (hasParts25OrBelow && item.surahs) ? item.surahs : '';
      return {
        day: item.day,
        parts: item.parts,
        surahs: item.surahs || '',
        nearReview: item.parts,
        distantReview: displayedSurahs || item.parts,
        singleReview: displayedSurahs ? (item.parts + ' (' + displayedSurahs + ')') : item.parts
      };
    });
  }
  window.REVISION_PATTERNS_20_JUZ = REVISION_PATTERNS_20_JUZ;
  window.get20JuzRevisionSchedule = get20JuzRevisionSchedule;

  function getSurahsArray() {
    return (typeof window !== 'undefined' && window.QURAN_SURAHS) || (typeof QURAN_SURAHS !== 'undefined' ? QURAN_SURAHS : []);
  }

  function getJuzPageSpan(j) {
    return {
      start: j <= 1 ? 1 : (j - 1) * 20 + 2,
      end: j >= 30 ? 604 : j * 20 + 1
    };
  }

  function mergePageIntervalsLength(intervals) {
    if (!intervals || intervals.length === 0) return 0;
    const sorted = intervals
      .map(pair => [Math.min(pair[0], pair[1]), Math.max(pair[0], pair[1])])
      .sort((a, b) => a[0] - b[0]);
    let total = 0;
    let curStart = sorted[0][0];
    let curEnd = sorted[0][1];
    for (let i = 1; i < sorted.length; i++) {
      const s = sorted[i][0];
      const e = sorted[i][1];
      if (s <= curEnd + 1) {
        if (e > curEnd) curEnd = e;
      } else {
        total += (curEnd - curStart + 1);
        curStart = s;
        curEnd = e;
      }
    }
    total += (curEnd - curStart + 1);
    return total;
  }

  function getTargetSurahCompletionState(override) {
    const list = getSurahsArray();
    let prof = null;
    try {
      const profStr = localStorage.getItem('tibyan_user_profile');
      if (profStr) prof = JSON.parse(profStr);
    } catch (_) { }

    let surahObj = null;
    if (override && override.surahId) {
      surahObj = list.find(s => s.id === parseInt(override.surahId, 10)) || null;
    } else if (override && override.name) {
      const clean = String(override.name).replace(/^سورة\s+/, '').trim();
      surahObj = list.find(s => s.name === clean) || null;
    } else if (AppState.surahConfig && AppState.surahConfig.name) {
      const clean = String(AppState.surahConfig.name).replace(/^سورة\s+/, '').trim();
      surahObj = list.find(s => s.name === clean) || null;
    }
    if (!surahObj && prof && prof.currentTarget && prof.currentTarget.surahId) {
      surahObj = list.find(s => s.id === parseInt(prof.currentTarget.surahId, 10)) || null;
    }

    const status = (override && override.status !== undefined && override.status !== null)
      ? String(override.status)
      : ((AppState.surahConfig && AppState.surahConfig.status) || (prof && prof.currentTarget && prof.currentTarget.status) || 'new');
    const totalVerses = surahObj ? surahObj.verses : (parseInt(AppState.surahConfig && AppState.surahConfig.totalVerses, 10) || 0);
    const rawVerse = (override && override.currentVerse !== undefined && override.currentVerse !== null)
      ? override.currentVerse
      : ((AppState.surahConfig && AppState.surahConfig.currentVerse !== undefined)
        ? AppState.surahConfig.currentVerse
        : (prof && prof.currentTarget ? prof.currentTarget.currentVerse : 0));
    const currentVerse = Math.max(0, parseInt(rawVerse, 10) || 0);

    const isCompletedStatus = (isReadyForConsolidationStatus(status) || status === 'consolidation_completed' || status === 'completed' || status === 'consolidated');
    const reachedEnd = (totalVerses > 0 && currentVerse >= totalVerses && status !== 'new');
    const isCompleted = isCompletedStatus || reachedEnd;

    return {
      surahObj,
      surahId: surahObj ? surahObj.id : null,
      status,
      currentVerse,
      totalVerses,
      isCompleted
    };
  }
  window.getTargetSurahCompletionState = getTargetSurahCompletionState;

  function computeCompletedJuzAndMeta(cfg) {
    const list = getSurahsArray();
    const mem = (cfg && cfg.memorization) ? cfg.memorization : (cfg || {});
    const memType = (cfg && cfg.memType) || mem.type || 'juz';
    const memVal = (cfg && cfg.memVal !== undefined) ? cfg.memVal : mem.value;
    const direction = (cfg && cfg.direction) || mem.direction || (AppState.reverseMemorizationOrder ? 'nas_to_fatihah' : 'fatihah_to_nas');
    const targetOverride = (cfg && (cfg.targetOverride || cfg.currentTarget)) || null;
    const targetState = getTargetSurahCompletionState(targetOverride);

    const incompleteSurahId = (!targetState.isCompleted && targetState.surahId) ? targetState.surahId : null;
    const incS = (!targetState.isCompleted && targetState.surahObj) ? targetState.surahObj : null;

    const explicitCompletedIds = new Set();
    if (Array.isArray(AppState.completedSurahs)) {
      AppState.completedSurahs.forEach(item => {
        const nm = typeof item === 'string' ? item : (item && item.name);
        if (nm) {
          const clean = String(nm).replace(/^سورة\s+/, '').trim();
          const found = list.find(s => s.name === clean);
          if (found) explicitCompletedIds.add(found.id);
        }
      });
    }
    if (targetState.isCompleted && targetState.surahId) {
      explicitCompletedIds.add(targetState.surahId);
    }
    if (incompleteSurahId !== null) {
      explicitCompletedIds.delete(incompleteSurahId);
    }

    let scopeStartPage = 1;
    let scopeEndPage = 604;
    let rawJuz = 20;
    let baseJuzList = [];
    const allowedSurahIds = new Set();
    const juzMap = (typeof JUZ_SURAH_MAP !== 'undefined' ? JUZ_SURAH_MAP : []);

    const addJuzSurahs = (juzNumbers) => {
      juzNumbers.forEach(jNum => {
        const entry = juzMap.find(m => m.juz === jNum);
        if (entry) {
          for (let sid = entry.from; sid <= entry.to; sid++) allowedSurahIds.add(sid);
        }
      });
    };

    if (memType === 'khatim') {
      scopeStartPage = 1;
      scopeEndPage = 604;
      rawJuz = 30;
      baseJuzList = direction === 'fatihah_to_nas'
        ? Array.from({ length: 30 }, (_, i) => i + 1)
        : Array.from({ length: 30 }, (_, i) => 30 - i);
      list.forEach(s => allowedSurahIds.add(s.id));
    } else if (memType === 'juz') {
      const nJuz = Math.min(30, Math.max(1, parseInt(memVal, 10) || 20));
      rawJuz = nJuz;
      if (direction === 'fatihah_to_nas') {
        baseJuzList = Array.from({ length: nJuz }, (_, i) => i + 1);
        scopeStartPage = 1;
        scopeEndPage = getJuzPageSpan(nJuz).end;
      } else {
        const minJ = Math.max(1, 31 - nJuz);
        baseJuzList = Array.from({ length: 30 - minJ + 1 }, (_, i) => 30 - i);
        scopeStartPage = getJuzPageSpan(minJ).start;
        scopeEndPage = 604;
      }
      addJuzSurahs(baseJuzList);
    } else if (memType === 'juz_range') {
      const fj = parseInt(memVal && memVal.from, 10) || 1;
      const tj = parseInt(memVal && memVal.to, 10) || 30;
      const minJ = Math.min(fj, tj);
      const maxJ = Math.max(fj, tj);
      rawJuz = Math.max(1, maxJ - minJ + 1);
      scopeStartPage = getJuzPageSpan(minJ).start;
      scopeEndPage = getJuzPageSpan(maxJ).end;
      baseJuzList = direction === 'fatihah_to_nas'
        ? Array.from({ length: rawJuz }, (_, i) => minJ + i)
        : Array.from({ length: rawJuz }, (_, i) => maxJ - i);
      addJuzSurahs(baseJuzList);
    } else if (memType === 'surah_range') {
      const fs = parseInt(memVal && memVal.from, 10) || 1;
      const ts = parseInt(memVal && memVal.to, 10) || 114;
      const minS = Math.min(fs, ts);
      const maxS = Math.max(fs, ts);
      for (let sid = minS; sid <= maxS; sid++) allowedSurahIds.add(sid);
    } else {
      rawJuz = 0;
      scopeStartPage = 0;
      scopeEndPage = 0;
    }

    explicitCompletedIds.forEach(cid => allowedSurahIds.add(cid));
    if (incompleteSurahId !== null) {
      allowedSurahIds.delete(incompleteSurahId);
    }

    let hasOverlapWithIncomplete = false;
    let hasExtraCompletedOutsideScope = false;
    let totalJuz = 0.5;

    if (memType === 'surah_range' || memType === 'beginner') {
      const completedList = list.filter(s => allowedSurahIds.has(s.id));
      const completedPages = mergePageIntervalsLength(completedList.map(s => [s.startPage || 1, s.endPage || s.startPage || 1]));
      totalJuz = completedPages > 0
        ? Math.max(0.5, Math.round((completedPages / 20) * 10) / 10)
        : (memType === 'beginner' ? 1 : 0.5);

      const matchedJuz = [];
      for (let j = 1; j <= 30; j++) {
        const span = getJuzPageSpan(j);
        const entry = juzMap.find(m => m.juz === j);
        const hasCompletedSurah = completedList.some(s => {
          const inMap = entry ? (s.id >= entry.from && s.id <= entry.to) : true;
          return inMap && s.startPage <= span.end && s.endPage >= span.start;
        });
        if (hasCompletedSurah) matchedJuz.push(j);
      }
      if (matchedJuz.length > 0) {
        baseJuzList = direction === 'fatihah_to_nas' ? matchedJuz : matchedJuz.slice().reverse();
      }
    } else {
      let adjustedJuz = rawJuz;
      if (incS) {
        const overlapStart = Math.max(scopeStartPage, incS.startPage || 1);
        const overlapEnd = Math.min(scopeEndPage, incS.endPage || incS.startPage || 1);
        if (overlapEnd >= overlapStart) {
          hasOverlapWithIncomplete = true;
          const overlapPages = overlapEnd - overlapStart + 1;
          adjustedJuz = Math.max(0.5, Math.round((adjustedJuz - (overlapPages / 20)) * 10) / 10);
        }
      }
      if (memType !== 'khatim' && explicitCompletedIds.size > 0) {
        let extraPages = 0;
        explicitCompletedIds.forEach(cid => {
          const cs = list.find(s => s.id === cid);
          if (!cs) return;
          const csStart = cs.startPage || 1;
          const csEnd = cs.endPage || csStart;
          const len = csEnd - csStart + 1;
          const overlapS = Math.max(scopeStartPage, csStart);
          const overlapE = Math.min(scopeEndPage, csEnd);
          const inside = overlapE >= overlapS ? (overlapE - overlapS + 1) : 0;
          const outside = Math.max(0, len - inside);
          if (outside > 0) {
            hasExtraCompletedOutsideScope = true;
            extraPages += outside;
            for (let j = 1; j <= 30; j++) {
              const span = getJuzPageSpan(j);
              if (csStart <= span.end && csEnd >= span.start && !baseJuzList.includes(j)) {
                baseJuzList.push(j);
              }
            }
          }
        });
        if (extraPages > 0) {
          adjustedJuz = Math.min(30, Math.round((adjustedJuz + (extraPages / 20)) * 10) / 10);
          baseJuzList.sort((a, b) => direction === 'fatihah_to_nas' ? (a - b) : (b - a));
        }
      }
      totalJuz = Math.max(0.5, adjustedJuz);
    }

    // استبعاد أي جزء لم يتبقَّ فيه سورة مكتملة مسموح بها
    baseJuzList = baseJuzList.filter(jNum => {
      const entry = juzMap.find(m => m.juz === jNum);
      if (!entry) return false;
      for (let sid = entry.from; sid <= entry.to; sid++) {
        if (allowedSurahIds.has(sid)) return true;
      }
      return false;
    });

    const scheduleOpts = {
      incompleteSurahId,
      allowedSurahIds,
      allJuzList: baseJuzList.length ? baseJuzList : undefined,
      direction,
      forceDynamic: (
        memType === 'surah_range' ||
        memType === 'juz_range' ||
        direction === 'fatihah_to_nas' ||
        hasOverlapWithIncomplete ||
        hasExtraCompletedOutsideScope
      )
    };

    return {
      totalJuz,
      incompleteSurahId,
      targetState,
      allowedSurahIds,
      scheduleOpts
    };
  }
  window.computeCompletedJuzAndMeta = computeCompletedJuzAndMeta;

  function formatFilteredDaySurahs(juzEntries, opts) {
    const surahList = getSurahsArray();
    const incompleteId = (opts && opts.incompleteSurahId) ? parseInt(opts.incompleteSurahId, 10) : null;
    const allowedRaw = opts && opts.allowedSurahIds;
    const allowedSet = allowedRaw instanceof Set
      ? allowedRaw
      : (Array.isArray(allowedRaw) ? new Set(allowedRaw) : null);
    const direction = (opts && opts.direction) || 'nas_to_fatihah';

    const idSet = new Set();
    juzEntries.forEach(entry => {
      if (!entry) return;
      for (let sid = entry.from; sid <= entry.to; sid++) {
        if (incompleteId !== null && sid === incompleteId) continue;
        if (allowedSet && !allowedSet.has(sid)) continue;
        idSet.add(sid);
      }
    });

    const sortedIds = Array.from(idSet).sort((a, b) => a - b);
    if (sortedIds.length === 0) return '';
    const minId = sortedIds[0];
    const maxId = sortedIds[sortedIds.length - 1];
    const sMin = surahList.find(x => x.id === minId);
    const sMax = surahList.find(x => x.id === maxId);
    if (!sMin || !sMax) return '';
    if (sMin.id === sMax.id) return `سورة ${sMax.name}`;
    return direction === 'fatihah_to_nas'
      ? `من سورة ${sMin.name} إلى سورة ${sMax.name}`
      : `من سورة ${sMax.name} إلى سورة ${sMin.name}`;
  }

  function refreshDynamicReviewPlanFromAppState() {
    let prof = null;
    try {
      const str = localStorage.getItem('tibyan_user_profile');
      if (str) prof = JSON.parse(str);
    } catch (_) { }

    const amount = parseFloat(
      AppState.revisionDailyAmount ||
      (prof && prof.schedule && (prof.schedule.revisionDailyAmount || prof.schedule.dailyReviewAmount)) ||
      2
    ) || 2;

    const meta = computeCompletedJuzAndMeta(prof || {
      memorization: {
        type: 'juz',
        value: AppState.totalCycleDays ? Math.round(AppState.totalCycleDays * amount) : 20,
        direction: AppState.reverseMemorizationOrder ? 'nas_to_fatihah' : 'fatihah_to_nas'
      }
    });
    const calculatedDays = Math.max(1, Math.ceil(meta.totalJuz / amount));
    AppState.totalCycleDays = calculatedDays;
    AppState.revisionDailyAmount = amount;
    AppState.tenDaySchedule = getDynamicRevisionSchedule(meta.totalJuz, amount, meta.scheduleOpts);

    if (prof) {
      if (!prof.schedule) prof.schedule = {};
      prof.schedule.revisionCycleDays = calculatedDays;
      prof.schedule.revisionDailyAmount = amount;
      try {
        localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
        if (window.quranStorage && window.quranStorage.uid) {
          localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(prof));
        }
      } catch (_) { }
    }

    const badgeText = document.getElementById('reviewCycleBadgeText');
    if (badgeText) {
      const daysLabel = calculatedDays === 1 ? 'يوم واحد' : (calculatedDays === 2 ? 'يومين' : (calculatedDays >= 3 && calculatedDays <= 10 ? `${calculatedDays} أيام` : `${calculatedDays} يوماً`));
      badgeText.textContent = `عشان يثبت محفوظك وما يتفلت، كرّر مقدار مراجعتك اليومي مرتين غيباً — وبتختم محفوظك كامل كل ${daysLabel}.`;
    }
    if (typeof renderPeriodicReview === 'function') {
      renderPeriodicReview(getCurrentDailyLog());
    }
    if (typeof renderTenDayScheduleTable === 'function') {
      renderTenDayScheduleTable();
    }
  }
  window.refreshDynamicReviewPlanFromAppState = refreshDynamicReviewPlanFromAppState;

  // توليد جدول المراجعة ديناميكياً بناءً على مقدار المراجعة اليومي وإجمالي أجزاء المحفوظ المكتمل
  function getDynamicRevisionSchedule(totalJuz, dailyAmount, opts = null) {
    const tJuz = Math.max(0.5, parseFloat(totalJuz) || 20);
    const dAmount = Math.max(0.25, parseFloat(dailyAmount) || 2);
    const days = Math.max(1, Math.ceil(tJuz / dAmount));
    const forceDyn = !!(opts && opts.forceDynamic);

    // إذا كان المحفوظ 20 جزءاً مكتملة والمقدار جزئين (10 أيام) أو 3 أجزاء (7 أيام)، نعتمد التوزيع المتقن المعتمد
    if (!forceDyn && tJuz === 20 && days === 10 && REVISION_PATTERNS_20_JUZ[10]) {
      return get20JuzRevisionSchedule(10);
    }
    if (!forceDyn && tJuz === 20 && days === 7 && REVISION_PATTERNS_20_JUZ[7]) {
      return get20JuzRevisionSchedule(7);
    }

    let allJuz = (opts && Array.isArray(opts.allJuzList) && opts.allJuzList.length > 0)
      ? opts.allJuzList.slice()
      : [];
    if (allJuz.length === 0) {
      for (let j = 30; j >= Math.max(1, 31 - Math.ceil(tJuz)); j--) {
        allJuz.push(j);
      }
      if (allJuz.length === 0) allJuz.push(30);
    }

    const list = [];
    const juzMap = (typeof JUZ_SURAH_MAP !== 'undefined' ? JUZ_SURAH_MAP : []);

    for (let d = 1; d <= days; d++) {
      const startIdx = (d - 1) * dAmount;
      const endIdx = Math.min(allJuz.length, d * dAmount);
      const jStartFloor = Math.min(allJuz.length - 1, Math.floor(startIdx));
      const jEndCeil = Math.min(allJuz.length, Math.ceil(endIdx));
      const dayJuzList = allJuz.slice(jStartFloor, Math.max(jStartFloor + 1, jEndCeil));

      let partsText = '';
      let surahsText = '';

      if (dAmount === 0.5) {
        const jNum = allJuz[Math.min(allJuz.length - 1, Math.floor(startIdx))] || allJuz[allJuz.length - 1];
        const isSecondHalf = (d % 2 === 1);
        const hizbNum = isSecondHalf ? (jNum * 2) : (jNum * 2 - 1);
        partsText = `الجزء ${jNum} (الحزب ${hizbNum})`;
        const entry = juzMap.find(m => m.juz === jNum);
        surahsText = entry ? formatFilteredDaySurahs([entry], opts) : '';
      } else {
        if (dayJuzList.length === 1) {
          partsText = `الجزء ${dayJuzList[0]}`;
        } else if (dayJuzList.length === 2) {
          partsText = `الجزء ${dayJuzList[0]} + ${dayJuzList[1]}`;
        } else if (dayJuzList.length === 3) {
          partsText = `الجزء ${dayJuzList[0]} + ${dayJuzList[1]} + ${dayJuzList[2]}`;
        } else {
          partsText = `من الجزء ${dayJuzList[0]} إلى الجزء ${dayJuzList[dayJuzList.length - 1]}`;
        }

        const dayEntries = dayJuzList.map(jNum => juzMap.find(m => m.juz === jNum)).filter(Boolean);
        surahsText = formatFilteredDaySurahs(dayEntries, opts);
      }

      list.push({
        day: d,
        parts: partsText,
        surahs: surahsText,
        nearReview: partsText,
        distantReview: surahsText ? `${partsText} (${surahsText})` : partsText,
        singleReview: surahsText ? `${partsText} (${surahsText})` : partsText
      });
    }

    return list;
  }
  window.getDynamicRevisionSchedule = getDynamicRevisionSchedule;

  let _unifiedPlanInitialized = false;
  function initUnifiedPlanSettings() {
    if (_unifiedPlanInitialized) return;
    const memTypeSelect = document.getElementById('unifMemTypeSelect');
    const juzContainer = document.getElementById('unifJuzContainer');
    const juzSelect = document.getElementById('unifJuzCount');
    const juzRangeContainer = document.getElementById('unifJuzRangeContainer');
    const rangeFromJuz = document.getElementById('unifRangeFromJuz');
    const rangeToJuz = document.getElementById('unifRangeToJuz');
    const rangeContainer = document.getElementById('unifSurahRangeContainer');
    const rangeFrom = document.getElementById('unifRangeFromSurah');
    const rangeTo = document.getElementById('unifRangeToSurah');
    const dirSelect = document.getElementById('unifDirectionSelect');
    const targetSurah = document.getElementById('unifTargetSurahSelect');
    const statusSelect = document.getElementById('unifSurahStatusSelect');
    const verseGroup = document.getElementById('unifCurrentVerseGroup');
    const verseInput = document.getElementById('unifCurrentVerseInput');
    const cycleDaysSelect = document.getElementById('unifCycleDaysSelect');
    const dailyAmountInput = document.getElementById('unifReviewDailyAmountInput');
    const btnPreviewSchedule = document.getElementById('btnPreviewReviewSchedule');
    const dailyNewSelect = document.getElementById('unifDailyNewSelect');
    const weekDayBtns = document.querySelectorAll('#unifiedWeekScheduleBar .unif-week-day-btn');
    const saveBtn = document.getElementById('saveUnifiedPlanBtn');

    if (!saveBtn) return;
    _unifiedPlanInitialized = true;

    function getSurahList() {
      return (typeof window !== 'undefined' && window.QURAN_SURAHS) || (typeof QURAN_SURAHS !== 'undefined' ? QURAN_SURAHS : []);
    }

    // تعبئة كافة القوائم المنسدلة: السور الـ 114 والأجزاء الـ 30 بالأسماء والأرقام
    function populateDropdowns() {
      const list = getSurahList();

      // 1. قائمة السورة المستهدفة
      if (targetSurah && targetSurah.children.length === 0 && list.length) {
        list.forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.id;
          opt.textContent = `${s.id}. سورة ${s.name} (${s.verses} آية)`;
          targetSurah.appendChild(opt);
        });
      }

      // 2. قائمتي نطاق السور (من سورة إلى سورة) بالاسم الكامل
      if (rangeFrom && rangeFrom.children.length === 0 && list.length) {
        list.forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.id;
          opt.textContent = `${s.id}. سورة ${s.name}`;
          rangeFrom.appendChild(opt);
        });
      }
      if (rangeTo && rangeTo.children.length === 0 && list.length) {
        list.forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.id;
          opt.textContent = `${s.id}. سورة ${s.name}`;
          rangeTo.appendChild(opt);
        });
        if (rangeTo.options.length) {
          rangeTo.selectedIndex = rangeTo.options.length - 1;
        }
      }

      // 3. قوائم الأجزاء (1 إلى 30)
      if (juzSelect && juzSelect.children.length === 0) {
        for (let j = 1; j <= 30; j++) {
          const opt = document.createElement('option');
          opt.value = j;
          opt.textContent = j === 1 ? 'جزء واحد' : (j === 2 ? 'جزئين' : (j <= 10 ? `${j} أجزاء` : `${j} جزءاً`));
          juzSelect.appendChild(opt);
        }
        juzSelect.value = '10';
      }

      if (rangeFromJuz && rangeFromJuz.children.length === 0) {
        for (let j = 1; j <= 30; j++) {
          const opt = document.createElement('option');
          opt.value = j;
          opt.textContent = `الجزء ${j}`;
          rangeFromJuz.appendChild(opt);
        }
        rangeFromJuz.value = '1';
      }

      if (rangeToJuz && rangeToJuz.children.length === 0) {
        for (let j = 1; j <= 30; j++) {
          const opt = document.createElement('option');
          opt.value = j;
          opt.textContent = `الجزء ${j}`;
          rangeToJuz.appendChild(opt);
        }
        rangeToJuz.value = '30';
      }
    }

    // إظهار وإخفاء حقول المحفوظ السابق الشرطية
    function updateMemTypeVisibility() {
      const type = memTypeSelect ? memTypeSelect.value : 'khatim';
      if (juzContainer) juzContainer.style.display = (type === 'juz') ? 'block' : 'none';
      if (juzRangeContainer) juzRangeContainer.style.display = (type === 'juz_range') ? 'block' : 'none';
      if (rangeContainer) rangeContainer.style.display = (type === 'surah_range') ? 'block' : 'none';
      updateReviewBadgeAndDays();
    }

    // قراءة الإعدادات الجارية من الواجهة وحساب المحفوظ المكتمل (مع استبعاد السورة الجارية غير المكتملة)
    function getCompletedJuzMeta() {
      const memType = (memTypeSelect ? memTypeSelect.value : 'juz');
      let memVal = 20;
      if (memType === 'juz') {
        memVal = parseInt(juzSelect ? juzSelect.value : 20, 10) || 20;
      } else if (memType === 'juz_range') {
        memVal = {
          from: parseInt(rangeFromJuz ? rangeFromJuz.value : 1, 10) || 1,
          to: parseInt(rangeToJuz ? rangeToJuz.value : 30, 10) || 30
        };
      } else if (memType === 'surah_range') {
        memVal = {
          from: parseInt(rangeFrom ? rangeFrom.value : 1, 10) || 1,
          to: parseInt(rangeTo ? rangeTo.value : 114, 10) || 114
        };
      } else if (memType === 'khatim') {
        memVal = 30;
      } else {
        memVal = 0;
      }

      const direction = dirSelect ? dirSelect.value : 'nas_to_fatihah';
      const curTargetId = targetSurah ? (parseInt(targetSurah.value, 10) || 1) : null;
      const curStatus = statusSelect ? statusSelect.value : 'new';
      const curVerse = verseInput ? (parseInt(verseInput.value, 10) || 0) : 0;

      return computeCompletedJuzAndMeta({
        memType,
        memVal,
        direction,
        targetOverride: curTargetId ? { surahId: curTargetId, status: curStatus, currentVerse: curVerse } : null
      });
    }

    function getCompletedJuzCount() {
      return getCompletedJuzMeta().totalJuz;
    }

    function normalizeDailyReviewAmount(val) {
      const allowed = [0.5, 1, 1.5, 2, 2.5, 3];
      const num = parseFloat(val);
      if (isNaN(num) || num <= 0) return 2;
      return allowed.reduce((best, cur) => Math.abs(cur - num) < Math.abs(best - num) ? cur : best, allowed[0]);
    }

    // تحديث الشارة الإحصائية وحساب أيام دورة المراجعة تلقائياً
    function updateReviewBadgeAndDays(dailyAmount = null) {
      if (dailyAmount === null) {
        const selectEl = document.getElementById('unifReviewDailyAmountInput');
        dailyAmount = normalizeDailyReviewAmount(selectEl ? selectEl.value : 2);
      } else {
        dailyAmount = normalizeDailyReviewAmount(dailyAmount);
      }
      const meta = getCompletedJuzMeta();
      const totalJuz = meta.totalJuz;
      const calculatedDays = Math.max(1, Math.ceil(totalJuz / dailyAmount));

      if (cycleDaysSelect) cycleDaysSelect.value = String(calculatedDays);
      const selectEl = document.getElementById('unifReviewDailyAmountInput');
      if (selectEl) selectEl.value = String(dailyAmount);

      const badgeText = document.getElementById('reviewCycleBadgeText');
      if (badgeText) {
        const daysLabel = calculatedDays === 1 ? 'يوم واحد' : (calculatedDays === 2 ? 'يومين' : (calculatedDays >= 3 && calculatedDays <= 10 ? `${calculatedDays} أيام` : `${calculatedDays} يوماً`));
        badgeText.textContent = `عشان يثبت محفوظك وما يتفلت، كرّر مقدار مراجعتك اليومي مرتين غيباً — وبتختم محفوظك كامل كل ${daysLabel}.`;
      }

      return { totalJuz, scheduleOpts: meta.scheduleOpts, dailyAmount, calculatedDays };
    }

    // إظهار وإخفاء حقل رقم الآية حسب حالة السورة
    function updateSurahStatusVisibility() {
      const status = statusSelect ? statusSelect.value : 'new';
      const isProgress = (status === 'in_progress' || status === 'memorizing');
      if (verseGroup) {
        verseGroup.style.display = isProgress ? 'block' : 'none';
      }
      if (!isProgress && verseInput) {
        if (status === 'new') verseInput.value = '0';
      }
      updateReviewBadgeAndDays();
    }

    // دالة حساب المقدار اليومي المقترح بناءً على المحفوظ ودورة الأيام
    function calculateDailyReviewAmount(memType, cycleDays) {
      let totalAjzaa = 30;
      let totalPages = 604;
      const list = getSurahList();

      if (memType === 'khatim') {
        totalAjzaa = 30;
        totalPages = 604;
      } else if (memType === 'juz') {
        totalAjzaa = parseInt(juzSelect ? juzSelect.value : 10, 10) || 10;
        totalPages = totalAjzaa * 20;
      } else if (memType === 'juz_range') {
        const fj = parseInt(rangeFromJuz ? rangeFromJuz.value : 1, 10) || 1;
        const tj = parseInt(rangeToJuz ? rangeToJuz.value : 30, 10) || 30;
        totalAjzaa = Math.abs(tj - fj) + 1;
        totalPages = totalAjzaa * 20;
      } else if (memType === 'surah_range') {
        const fs = parseInt(rangeFrom ? rangeFrom.value : 1, 10) || 1;
        const ts = parseInt(rangeTo ? rangeTo.value : 114, 10) || 114;
        const minS = Math.min(fs, ts);
        const maxS = Math.max(fs, ts);
        const sStart = list.find(s => s.id === minS) || { startPage: 1 };
        const sEnd = list.find(s => s.id === maxS) || { endPage: 604 };
        totalPages = Math.max(1, Math.abs((sEnd.endPage || sEnd.startPage || 604) - (sStart.startPage || 1)) + 1);
        totalAjzaa = Math.max(0.5, Math.round((totalPages / 20) * 10) / 10);
      } else {
        totalAjzaa = 1;
        totalPages = 20;
      }

      const cDays = parseInt(cycleDays, 10) || 10;
      const dailyPages = Math.max(1, Math.round(totalPages / cDays));
      const dailyAjzaa = Math.max(0.25, Math.round((totalAjzaa / cDays) * 10) / 10);

      let amountLabel = '';
      if (dailyPages <= 3) {
        amountLabel = `ربع حزب (حوالي ${dailyPages} صفحات يومياً)`;
      } else if (dailyPages <= 6) {
        amountLabel = `نصف حزب (حوالي ${dailyPages} صفحات يومياً)`;
      } else if (dailyPages <= 12) {
        amountLabel = `نصف جزء (حزب كامل - ${dailyPages} صفحة يومياً)`;
      } else if (dailyPages <= 17) {
        amountLabel = `3 أرباع الجزء (حوالي ${dailyPages} صفحة يومياً)`;
      } else if (dailyPages <= 24) {
        amountLabel = `جزء كامل يومياً (${dailyPages} صفحة)`;
      } else if (dailyPages <= 34) {
        amountLabel = `جزء ونصف يومياً (${dailyPages} صفحة)`;
      } else if (dailyPages <= 45) {
        amountLabel = `جزئين يومياً (${dailyPages} صفحة)`;
      } else if (dailyPages <= 65) {
        amountLabel = `3 أجزاء يومياً (${dailyPages} صفحة)`;
      } else {
        const j = Math.round(dailyPages / 20);
        amountLabel = `${j} أجزاء يومياً (${dailyPages} صفحة)`;
      }

      const ajzaaText = totalAjzaa === 1 ? 'جزء واحد' : (totalAjzaa === 2 ? 'جزئين' : `${totalAjzaa} أجزاء`);
      const detailsLabel = `بناءً على ختم محفوظك السابق (${ajzaaText} / ${totalPages} صفحة) كل ${cDays} أيام`;

      return { amountLabel, detailsLabel, dailyPages, dailyAjzaa, totalAjzaa, totalPages };
    }

    // تفاعل القائمة المنسدلة لمقدار المراجعة اليومي بالأجزاء (0.5 إلى 3 أجزاء)
    if (dailyAmountInput) {
      dailyAmountInput.addEventListener('change', () => {
        const amount = normalizeDailyReviewAmount(dailyAmountInput.value);
        const res = updateReviewBadgeAndDays(amount);
        AppState.totalCycleDays = res.calculatedDays;
        AppState.revisionDailyAmount = res.dailyAmount;
        AppState.tenDaySchedule = getDynamicRevisionSchedule(res.totalJuz, res.dailyAmount, res.scheduleOpts);
        persistState();
        if (typeof triggerHaptic === 'function') triggerHaptic(15);
      });
    }

    // ربط الأحداث عند تعديل الحقول
    if (memTypeSelect) memTypeSelect.addEventListener('change', () => {
      updateMemTypeVisibility();
      updateReviewBadgeAndDays();
    });
    if (juzSelect) juzSelect.addEventListener('change', () => updateReviewBadgeAndDays());
    if (rangeFromJuz) rangeFromJuz.addEventListener('change', () => updateReviewBadgeAndDays());
    if (rangeToJuz) rangeToJuz.addEventListener('change', () => updateReviewBadgeAndDays());
    if (rangeFrom) rangeFrom.addEventListener('change', () => updateReviewBadgeAndDays());
    if (rangeTo) rangeTo.addEventListener('change', () => updateReviewBadgeAndDays());
    if (dirSelect) dirSelect.addEventListener('change', () => updateReviewBadgeAndDays());
    if (targetSurah) targetSurah.addEventListener('change', () => updateReviewBadgeAndDays());
    if (statusSelect) statusSelect.addEventListener('change', updateSurahStatusVisibility);
    if (verseInput) {
      verseInput.addEventListener('input', () => updateReviewBadgeAndDays());
      verseInput.addEventListener('change', () => updateReviewBadgeAndDays());
    }

    // ==============================================================
    // نافذة منبثقة تفاعلية: معاينة جدول وتقسيم السور في المراجعة
    // ==============================================================
    const modalEl = document.getElementById('reviewScheduleModal');
    const closeBtn = document.getElementById('closeReviewScheduleModalBtn');
    const doneBtn = document.getElementById('btnDoneReviewScheduleModal');

    function openReviewScheduleModal() {
      if (!modalEl) return;
      if (typeof triggerHaptic === 'function') triggerHaptic(15);

      const res = updateReviewBadgeAndDays();
      const cDays = res.calculatedDays;
      const scheduleRows = getDynamicRevisionSchedule(res.totalJuz, res.dailyAmount, res.scheduleOpts);

      // مزامنة حالة التطبيق مع جدول النمط المعتمد
      AppState.totalCycleDays = cDays;
      AppState.revisionDailyAmount = res.dailyAmount;
      AppState.tenDaySchedule = scheduleRows;

      const previewProfile = {
        memorization: {
          type: memTypeSelect ? memTypeSelect.value : 'juz',
          value: res.totalJuz,
          direction: dirSelect ? dirSelect.value : 'nas_to_fatihah'
        },
        currentTarget: {
          surahId: targetSurah ? (parseInt(targetSurah.value, 10) || 1) : 1,
          status: statusSelect ? statusSelect.value : 'new',
          currentVerse: verseInput ? (parseInt(verseInput.value, 10) || 0) : 0
        },
        schedule: {
          revisionCycleDays: cDays,
          revisionDailyAmount: res.dailyAmount
        }
      };

      renderReviewScheduleModalContent(cDays, scheduleRows, previewProfile, res.totalJuz, res.dailyAmount);

      modalEl.removeAttribute('hidden');
      modalEl.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }

    function closeReviewScheduleModal() {
      if (!modalEl) return;
      const res = updateReviewBadgeAndDays();
      const cDays = res.calculatedDays;

      // حفظ النمط المختار في localStorage و AppState
      try {
        const prof = JSON.parse(localStorage.getItem('tibyan_user_profile')) || {};
        if (!prof.schedule) prof.schedule = {};
        prof.schedule.revisionCycleDays = cDays;
        prof.schedule.revisionDailyAmount = res.dailyAmount;
        prof.schedule.activeCycleDay = AppState.activeCycleDay || 1;
        prof.schedule.reviewDirection = getReviewDirection();
        localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
      } catch (_) { }

      AppState.totalCycleDays = cDays;
      AppState.revisionDailyAmount = res.dailyAmount;
      AppState.tenDaySchedule = getDynamicRevisionSchedule(res.totalJuz, res.dailyAmount, res.scheduleOpts);
      persistState();
      renderAll();

      modalEl.setAttribute('hidden', '');
      modalEl.style.display = 'none';
      document.body.style.overflow = '';
    }

    function renderReviewScheduleModalContent(cDays, scheduleRows, profile, totalJuz = 20, dailyAmount = 2) {
      const titleEl = document.getElementById('reviewScheduleModalTitle');
      const cycleDaysInfo = document.getElementById('modalCycleDaysInfo');
      const activeDayInfo = document.getElementById('modalActiveDayInfo');
      const toggleDirBtn = document.getElementById('btnToggleReviewDirection');
      const container = document.getElementById('modalScheduleDaysContainer');

      const currentActiveDay = AppState.activeCycleDay || 1;
      const isBackward = getReviewDirection() === 'backward';

      const amountTitles = {
        0.5: 'نصف جزء يومياً',
        1: 'جزء واحد يومياً',
        1.5: 'جزء ونصف يومياً',
        2: 'جزئين يومياً',
        2.5: 'جزئين ونصف يومياً',
        3: '3 أجزاء يومياً'
      };
      const amountTitle = amountTitles[dailyAmount] || `${dailyAmount} جزء يومياً`;

      if (titleEl) titleEl.textContent = `جدول المراجعة: ${amountTitle}`;
      if (cycleDaysInfo) cycleDaysInfo.textContent = `دورة: ${cDays} أيام`;
      if (activeDayInfo) activeDayInfo.textContent = `اليوم النشط: ${currentActiveDay}`;
      if (toggleDirBtn) {
        toggleDirBtn.textContent = isBackward ? 'السير: للخلف' : 'السير: للأمام';
        toggleDirBtn.classList.toggle('is-backward', isBackward);
        toggleDirBtn.setAttribute('aria-pressed', isBackward ? 'true' : 'false');
      }

      if (!container) return;
      container.innerHTML = '';

      scheduleRows.forEach(item => {
        const isCurrentActive = (item.day === currentActiveDay);
        const card = document.createElement('div');
        card.className = `modal-day-card ${isCurrentActive ? 'is-active' : ''}`;

        // قاعدة التسمية والعرض المنهجية:
        // الأجزاء من 30 إلى 26 تعرض برقم الجزء فقط دون ذكر أسماء السور
        // ابتداءً من الجزء 25 نزولاً إلى الجزء 1 تذكر أسماء السور المشمولة بوضوح إلى جانب رقم الجزء
        let surahsHtml = '';
        const partsForSurahCheck = (item.parts || '').replace(/\(الحزب[^)]*\)/g, '');
        const hasParts25OrBelow = /(?:^|[^\d])(2[0-5]|1\d|[1-9])(?:[^\d]|$)/.test(partsForSurahCheck);
        if (hasParts25OrBelow && item.surahs && item.surahs.trim()) {
          surahsHtml = `<div class="modal-day-surah-details"><strong>السور:</strong> ${item.surahs}</div>`;
        }

        card.innerHTML = `
          <div class="modal-day-card-header">
            <div class="modal-day-num">
              <span>اليوم ${item.day}</span>
              ${isCurrentActive ? '<span class="modal-day-active-tag">اليوم النشط للبدء</span>' : ''}
            </div>
            <button type="button" class="btn-modal-day-active ${isCurrentActive ? 'is-active' : 'not-active'}" data-day="${item.day}" ${isCurrentActive ? 'disabled' : ''}>
              ${isCurrentActive ? '● نشط' : 'تفعيل'}
            </button>
          </div>
          <div class="modal-day-parts">
            ${item.parts || item.nearReview || 'المقرر اليومي'}
          </div>
          ${surahsHtml}
        `;

        const btnAct = card.querySelector('.btn-modal-day-active.not-active');
        if (btnAct) {
          btnAct.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof triggerHaptic === 'function') triggerHaptic(20);
            AppState.activeCycleDay = item.day;
            const currentLog = getCurrentDailyLog();
            if (currentLog) {
              currentLog.cycleDay = item.day;
              currentLog.reviewStepAdvanced = false;
            }
            AppState.cycleAnchor = { date: AppState.selectedDate, cycleDay: item.day };

            try {
              const prof = JSON.parse(localStorage.getItem('tibyan_user_profile')) || {};
              if (!prof.schedule) prof.schedule = {};
              prof.schedule.activeCycleDay = item.day;
              prof.schedule.reviewDirection = getReviewDirection();
              localStorage.setItem('tibyan_user_profile', JSON.stringify(prof));
            } catch (_) { }

            persistState();
            renderAll();
            renderReviewScheduleModalContent(cDays, scheduleRows, profile, totalJuz, dailyAmount);
            if (typeof renderTenDayScheduleTable === 'function') renderTenDayScheduleTable();
            showToast(`تم، حدّدنا اليوم ${item.day} كيومك النشط`);
          });
        }

        container.appendChild(card);
      });
    }

    const toggleReviewDirBtn = document.getElementById('btnToggleReviewDirection');
    if (toggleReviewDirBtn && !toggleReviewDirBtn.dataset.bound) {
      toggleReviewDirBtn.dataset.bound = '1';
      toggleReviewDirBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof triggerHaptic === 'function') triggerHaptic(15);
        const nextDir = getReviewDirection() === 'backward' ? 'forward' : 'backward';
        setReviewDirection(nextDir);
        const res = updateReviewBadgeAndDays();
        const cDays = res.calculatedDays;
        const scheduleRows = getDynamicRevisionSchedule(res.totalJuz, res.dailyAmount, res.scheduleOpts);
        renderReviewScheduleModalContent(cDays, scheduleRows, null, res.totalJuz, res.dailyAmount);
        persistState();
        renderAll();
        showToast(nextDir === 'backward' ? 'فعلنا المراجعة بالاتجاه العكسي' : 'فعلنا المراجعة بالاتجاه الأمامي');
      });
    }

    if (btnPreviewSchedule) {
      btnPreviewSchedule.addEventListener('click', openReviewScheduleModal);
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', closeReviewScheduleModal);
    }
    if (doneBtn) {
      doneBtn.addEventListener('click', closeReviewScheduleModal);
    }
    if (modalEl) {
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeReviewScheduleModal();
      });
    }

    // التبديل التفاعلي رباعي الحالات لأيام الأسبوع (حفظ -> سرد -> اختبار -> راحة)
    function cycleUnifiedDayButtonState(btn) {
      const currentState = btn.dataset.state || 'rest';
      let nextState = 'active_memorization';
      let tag = 'حفظ';
      let title = 'يوم حفظ جديد ومراجعة';

      if (currentState === 'active_memorization') {
        nextState = 'sard_exam';
        tag = 'سرد';
        title = 'سرد متصل لمحفوظ الأسبوع';
      } else if (currentState === 'sard_exam') {
        nextState = 'weekly_test';
        tag = 'اختبار';
        title = 'يوم اختبار أسبوعي وتقييم';
      } else if (currentState === 'weekly_test') {
        nextState = 'rest';
        tag = 'راحة';
        title = 'عطلة وإجازة أسبوعية';
      } else {
        nextState = 'active_memorization';
        tag = 'حفظ';
        title = 'يوم حفظ جديد ومراجعة';
      }

      btn.dataset.state = nextState;
      btn.classList.remove('state-memorization', 'state-sard', 'state-test', 'state-rest');
      if (nextState === 'active_memorization') {
        btn.classList.add('state-memorization');
      } else if (nextState === 'sard_exam') {
        btn.classList.add('state-sard');
      } else if (nextState === 'weekly_test') {
        btn.classList.add('state-test');
      } else {
        btn.classList.add('state-rest');
      }

      const tagEl = btn.querySelector('.day-state-tag');
      if (tagEl) tagEl.textContent = tag;
      btn.title = title;
    }

    weekDayBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof triggerHaptic === 'function') triggerHaptic(12);
        cycleUnifiedDayButtonState(btn);
      });
    });

    // تعبئة النموذج من الإعدادات المحفوظة
    function populateUnifiedPlanForm() {
      populateDropdowns();
      let profile = null;
      try {
        const uidKey = (window.quranStorage && window.quranStorage.uid) ? ('tibyan_user_profile_' + window.quranStorage.uid) : null;
        const raw = (uidKey && localStorage.getItem(uidKey)) || localStorage.getItem('tibyan_user_profile');
        profile = raw ? JSON.parse(raw) : null;
      } catch (_) { }

      if (!profile) {
        profile = {
          name: localStorage.getItem('tibyan_user_name') || 'يا حافظ القرآن',
          memorization: {
            type: 'khatim',
            value: 30,
            direction: AppState.reverseMemorizationOrder ? 'nas_to_fatihah' : 'fatihah_to_nas'
          },
          currentTarget: {
            surahId: 1,
            currentVerse: 0,
            page: 1,
            status: 'new'
          },
          schedule: {
            dailyNewAmount: 1,
            memoDays: [0, 1, 2, 3],
            revisionDays: [0, 1, 2, 3, 4],
            offDays: [5, 6],
            revisionCycleDays: AppState.totalCycleDays || 10,
            isManualOverride: false,
            manualReviewAmount: '1'
          }
        };
        const list = getSurahList();
        if (list.length && AppState.surahConfig && AppState.surahConfig.name) {
          const cleanName = AppState.surahConfig.name.replace(/^سورة\s+/, '').trim();
          const sFound = list.find(s => s.name === cleanName);
          if (sFound) {
            profile.currentTarget.surahId = sFound.id;
            profile.currentTarget.page = sFound.startPage || 1;
            profile.currentTarget.status = AppState.surahConfig.status || 'new';
            profile.currentTarget.currentVerse = AppState.surahConfig.currentVerse || 0;
          }
        }
      }

      if (!profile.memorization) profile.memorization = {};
      if (!profile.currentTarget) profile.currentTarget = {};
      if (!profile.schedule) profile.schedule = {};

      // 1. رصيد المحفوظ
      if (memTypeSelect) memTypeSelect.value = profile.memorization.type || 'khatim';
      if (juzSelect && profile.memorization.type === 'juz') {
        juzSelect.value = String(profile.memorization.value || 10);
      }
      if (profile.memorization.type === 'juz_range' && profile.memorization.value) {
        if (rangeFromJuz) rangeFromJuz.value = String(profile.memorization.value.from || 1);
        if (rangeToJuz) rangeToJuz.value = String(profile.memorization.value.to || 30);
      }
      if (profile.memorization.type === 'surah_range' && profile.memorization.value) {
        if (rangeFrom) rangeFrom.value = String(profile.memorization.value.from || 1);
        if (rangeTo) rangeTo.value = String(profile.memorization.value.to || 114);
      }
      updateMemTypeVisibility();

      if (dirSelect) {
        dirSelect.value = profile.memorization.direction || (AppState.reverseMemorizationOrder ? 'nas_to_fatihah' : 'fatihah_to_nas');
      }

      // 2. السورة المستهدفة وحالتها
      if (targetSurah) targetSurah.value = String(profile.currentTarget.surahId || 1);
      if (statusSelect) {
        let st = (profile.currentTarget && profile.currentTarget.status) || 'new';
        if (st === 'memorizing') st = 'in_progress';
        if (isReadyForConsolidationStatus(st)) st = 'completed_tathbeet';
        statusSelect.value = st;
      }
      if (verseInput) {
        verseInput.value = (profile.currentTarget.currentVerse !== undefined)
          ? profile.currentTarget.currentVerse
          : ((AppState.surahConfig && AppState.surahConfig.currentVerse) || 0);
      }
      updateSurahStatusVisibility();

      // 3. المراجعة: اختيار المقدار اليومي بالأجزاء وحساب دورة الختم تلقائياً
      const savedDailyAmount = normalizeDailyReviewAmount((profile.schedule && (profile.schedule.revisionDailyAmount || profile.schedule.dailyReviewAmount)) || 2);
      if (dailyAmountInput) dailyAmountInput.value = String(savedDailyAmount);
      updateReviewBadgeAndDays(savedDailyAmount);

      // 4. الروتين اليومي
      if (dailyNewSelect && profile.schedule) {
        dailyNewSelect.value = String(profile.schedule.dailyNewAmount || 1);
      }

      // 5. أيام الأسبوع (السلسلة التفاعلية الرباعية: حفظ ← سرد ← اختبار ← راحة)
      const mDays = (profile.schedule && Array.isArray(profile.schedule.memoDays)) ? profile.schedule.memoDays : [0, 1, 2, 3, 4];
      const sDays = (profile.schedule && (Array.isArray(profile.schedule.sardDays) ? profile.schedule.sardDays : (Array.isArray(profile.schedule.examDays) ? profile.schedule.examDays : null))) || [6];
      const tDays = (profile.schedule && Array.isArray(profile.schedule.testDays)) ? profile.schedule.testDays : [];
      const oDays = (profile.schedule && Array.isArray(profile.schedule.offDays)) ? profile.schedule.offDays : [5];

      weekDayBtns.forEach(btn => {
        const d = parseInt(btn.dataset.day, 10);
        let state = 'rest';
        let tag = 'راحة';
        let title = 'عطلة وإجازة أسبوعية';

        const dKey = DAY_KEYS[d];
        const liveItem = (window.AppState && window.AppState.weeklySchedule) ? window.AppState.weeklySchedule[dKey] : null;
        const liveMode = liveItem ? getRoutineDayMode(liveItem) : null;

        if (liveMode === 'test' || tDays.includes(d)) {
          state = 'weekly_test';
          tag = 'اختبار';
          title = 'يوم اختبار أسبوعي وتقييم';
        } else if (liveMode === 'sard' || (!liveMode && sDays.includes(d))) {
          state = 'sard_exam';
          tag = 'سرد';
          title = 'سرد متصل لمحفوظ الأسبوع';
        } else if (liveMode === 'memo' || (!liveMode && mDays.includes(d))) {
          state = 'active_memorization';
          tag = 'حفظ';
          title = 'يوم حفظ جديد ومراجعة';
        } else if (liveMode === 'rest' || oDays.includes(d)) {
          state = 'rest';
          tag = 'راحة';
          title = 'عطلة وإجازة أسبوعية';
        }

        btn.dataset.state = state;
        btn.classList.remove('state-memorization', 'state-sard', 'state-test', 'state-rest');
        if (state === 'active_memorization') {
          btn.classList.add('state-memorization');
        } else if (state === 'sard_exam') {
          btn.classList.add('state-sard');
        } else if (state === 'weekly_test') {
          btn.classList.add('state-test');
        } else {
          btn.classList.add('state-rest');
        }
        const tagEl = btn.querySelector('.day-state-tag');
        if (tagEl) tagEl.textContent = tag;
        btn.title = title;
      });
    }

    // حفظ النموذج وتطبيق التغييرات
    if (saveBtn) {
      saveBtn.onclick = () => {
        if (typeof triggerHaptic === 'function') triggerHaptic(25);
        const memType = memTypeSelect ? memTypeSelect.value : 'khatim';
        let memVal = 30;
        if (memType === 'juz') {
          memVal = parseInt(juzSelect ? juzSelect.value : 10, 10) || 10;
        } else if (memType === 'juz_range') {
          const fj = parseInt(rangeFromJuz ? rangeFromJuz.value : 1, 10) || 1;
          const tj = parseInt(rangeToJuz ? rangeToJuz.value : 30, 10) || 30;
          memVal = { from: Math.min(fj, tj), to: Math.max(fj, tj) };
        } else if (memType === 'surah_range') {
          const f = parseInt(rangeFrom ? rangeFrom.value : 1, 10) || 1;
          const t = parseInt(rangeTo ? rangeTo.value : 114, 10) || 114;
          memVal = { from: Math.min(f, t), to: Math.max(f, t) };
        } else if (memType === 'khatim') {
          memVal = 30;
        } else {
          memVal = 0;
        }

        const sId = targetSurah ? (parseInt(targetSurah.value, 10) || 1) : 1;
        const sStatus = statusSelect ? statusSelect.value : 'new';
        const sDir = dirSelect ? dirSelect.value : 'fatihah_to_nas';

        const list = getSurahList();
        const sObj = list.find(s => s.id === sId) || { id: sId, name: 'الفاتحة', verses: 7, startPage: 1 };

        let curVerse = 0;
        if (sStatus === 'in_progress' || sStatus === 'memorizing') {
          curVerse = Math.min(sObj.verses, parseInt(verseInput ? verseInput.value : 0, 10) || 0);
        } else if (isReadyForConsolidationStatus(sStatus)) {
          curVerse = sObj.verses;
        } else {
          curVerse = 0;
        }

        let calculatedPage = sObj.startPage || 1;
        if (typeof window.getAyahPageNumber === 'function' && curVerse > 0) {
          calculatedPage = window.getAyahPageNumber(sId, curVerse);
        } else {
          calculatedPage = sObj.startPage || 1;
        }

        const memoDays = [];
        const sardDays = [];
        const testDays = [];
        const offDays = [];
        document.querySelectorAll('#unifiedWeekScheduleBar .unif-week-day-btn').forEach(b => {
          const d = parseInt(b.dataset.day, 10);
          const st = b.dataset.state || 'rest';
          if (st === 'active_memorization') {
            memoDays.push(d);
          } else if (st === 'sard_exam') {
            sardDays.push(d);
          } else if (st === 'weekly_test') {
            testDays.push(d);
          } else {
            offDays.push(d);
          }
        });

        const chosenAmount = parseFloat(document.getElementById('unifReviewDailyAmountInput') ? document.getElementById('unifReviewDailyAmountInput').value : 2) || 2;
        const totalJuz = getCompletedJuzCount();
        const chosenDays = Math.max(1, Math.ceil(totalJuz / chosenAmount));
        const calcRes = calculateDailyReviewAmount(memType, chosenDays);

        const userProfile = {
          name: localStorage.getItem('tibyan_user_name') || 'يا حافظ القرآن',
          memorization: {
            type: memType,
            value: memVal,
            direction: sDir
          },
          currentTarget: {
            surahId: sId,
            page: calculatedPage,
            status: sStatus,
            currentVerse: curVerse
          },
          schedule: {
            dailyNewAmount: parseFloat(dailyNewSelect ? dailyNewSelect.value : 1) || 1,
            memoDays: memoDays,
            sardDays: sardDays,
            examDays: sardDays,
            testDays: testDays,
            revisionDays: Array.from(new Set([...memoDays, ...testDays])),
            offDays: offDays,
            activeDays: Array.from(new Set([...memoDays, ...testDays])),
            revisionCycleDays: chosenDays,
            revisionDailyAmount: chosenAmount,
            activeCycleDay: AppState.activeCycleDay || 1,
            reviewDirection: getReviewDirection(),
            calculatedDailyReview: `${chosenAmount} جزء يومياً (ختم كل ${chosenDays} أيام)`,
            isManualOverride: false,
            manualReviewAmount: null,
            revisionMode: 'cycle',
            revisionAmount: 'auto'
          },
          completedAt: new Date().toISOString()
        };

        try {
          localStorage.setItem('tibyan_user_profile', JSON.stringify(userProfile));
          if (window.quranStorage && window.quranStorage.uid) {
            localStorage.setItem('tibyan_user_profile_' + window.quranStorage.uid, JSON.stringify(userProfile));
          }
          localStorage.setItem('tibyan_mushaf_page', String(calculatedPage));
          if (isReadyForConsolidationStatus(sStatus)) {
            const todayDateStr = getTodayDateString();
            localStorage.removeItem('seraj_tathbeet_cleared');
            localStorage.setItem('seraj_active_tathbeet_surah', sObj.name);
            localStorage.setItem('seraj_surah_memorized_date', todayDateStr);
            localStorage.removeItem('seraj_consolidation_completed_date');
            localStorage.removeItem('seraj_consolidation_completed_surah');
            if (window.AppState) {
              window.AppState.isConsolidationMode = false;
              if (window.AppState.surahConfig) {
                window.AppState.surahConfig.surahMemorizedDate = todayDateStr;
                window.AppState.surahConfig.consolidationCompletedDate = null;
                window.AppState.surahConfig.consolidationCompletedSurah = null;
              }
            }
            localStorage.removeItem('seraj_tathbeet_mode');
          } else {
            localStorage.removeItem('seraj_active_tathbeet_surah');
            localStorage.removeItem('seraj_surah_memorized_date');
            localStorage.removeItem('seraj_consolidation_completed_date');
            localStorage.removeItem('seraj_consolidation_completed_surah');
            if (window.AppState) {
              window.AppState.isConsolidationMode = false;
              if (window.AppState.surahConfig) {
                window.AppState.surahConfig.surahMemorizedDate = null;
                window.AppState.surahConfig.consolidationCompletedDate = null;
                window.AppState.surahConfig.consolidationCompletedSurah = null;
              }
            }
            localStorage.removeItem('seraj_tathbeet_mode');
          }
        } catch (e) {
          console.error(e);
        }

        if (window.AppState && window.AppState.weeklySchedule) {
          DAY_KEYS.forEach((dKey, idx) => {
            const isTest = testDays.includes(idx);
            const isSard = !isTest && sardDays.includes(idx);
            const isMemo = !isTest && !isSard && memoDays.includes(idx);
            const isOff = offDays.includes(idx) || (!isMemo && !isSard && !isTest);
            if (window.AppState.weeklySchedule[dKey]) {
              if (isTest) {
                window.AppState.weeklySchedule[dKey].hasNew = false;
                window.AppState.weeklySchedule[dKey].hasConsolidation = true;
                window.AppState.weeklySchedule[dKey].hasNearReview = true;
                window.AppState.weeklySchedule[dKey].hasDistantReview = true;
                window.AppState.weeklySchedule[dKey].isExamDay = false;
                window.AppState.weeklySchedule[dKey].isSardDay = false;
                window.AppState.weeklySchedule[dKey].isWeeklyTestDay = true;
                window.AppState.weeklySchedule[dKey].dayMode = 'test';
                window.AppState.weeklySchedule[dKey].customTask = '';
                window.AppState.weeklySchedule[dKey].note = 'يوم اختبار أسبوعي وتقييم';
              } else if (isSard) {
                window.AppState.weeklySchedule[dKey].hasNew = false;
                window.AppState.weeklySchedule[dKey].hasConsolidation = false;
                window.AppState.weeklySchedule[dKey].hasNearReview = false;
                window.AppState.weeklySchedule[dKey].hasDistantReview = false;
                window.AppState.weeklySchedule[dKey].isExamDay = true;
                window.AppState.weeklySchedule[dKey].isSardDay = true;
                window.AppState.weeklySchedule[dKey].isWeeklyTestDay = false;
                window.AppState.weeklySchedule[dKey].dayMode = 'sard';
                window.AppState.weeklySchedule[dKey].customTask = 'سرد متصل لمحفوظ الأسبوع';
                window.AppState.weeklySchedule[dKey].note = 'يوم السرد الأسبوعي';
              } else if (isOff) {
                window.AppState.weeklySchedule[dKey].hasNew = false;
                window.AppState.weeklySchedule[dKey].hasConsolidation = false;
                window.AppState.weeklySchedule[dKey].hasNearReview = false;
                window.AppState.weeklySchedule[dKey].hasDistantReview = false;
                window.AppState.weeklySchedule[dKey].isExamDay = false;
                window.AppState.weeklySchedule[dKey].isSardDay = false;
                window.AppState.weeklySchedule[dKey].isWeeklyTestDay = false;
                window.AppState.weeklySchedule[dKey].dayMode = 'rest';
                window.AppState.weeklySchedule[dKey].customTask = 'إجازة وراحة أسبوعية';
                window.AppState.weeklySchedule[dKey].note = 'يوم راحة وعطلة أسبوعية';
              } else if (isMemo) {
                window.AppState.weeklySchedule[dKey].hasNew = true;
                window.AppState.weeklySchedule[dKey].hasConsolidation = true;
                window.AppState.weeklySchedule[dKey].hasNearReview = true;
                window.AppState.weeklySchedule[dKey].hasDistantReview = true;
                window.AppState.weeklySchedule[dKey].isExamDay = false;
                window.AppState.weeklySchedule[dKey].isSardDay = false;
                window.AppState.weeklySchedule[dKey].isWeeklyTestDay = false;
                window.AppState.weeklySchedule[dKey].dayMode = 'memo';
                window.AppState.weeklySchedule[dKey].customTask = '';
                window.AppState.weeklySchedule[dKey].note = 'يوم حفظ ومراجعة وتثبيت';
              }
            }
          });
        }

        try {
          if (typeof window.applyProfileToAppState === 'function') {
            window.applyProfileToAppState(userProfile);
          }
          if (window.AppState && window.AppState.surahConfig && isReadyForConsolidationStatus(sStatus)) {
            window.AppState.surahConfig.status = 'ready_for_consolidation';
            window.AppState.surahConfig.surahMemorizedDate = getTodayDateString();
            window.AppState.surahConfig.consolidationCompletedDate = null;
            window.AppState.surahConfig.consolidationCompletedSurah = null;
          }
        } catch (err) {
          console.error('Error applying unified profile:', err);
        }

        if (typeof showToast === 'function') {
          showToast('تم، حفظنا خطتك وحدّثنا الجدول');
        }
        if (typeof hideSettingsSubpages === 'function') {
          hideSettingsSubpages();
        }
      };
    }

    window.populateUnifiedPlanForm = populateUnifiedPlanForm;
  }
  window.initUnifiedPlanSettings = initUnifiedPlanSettings;

  // ==============================================================
  // نظام الإشعارات الذكية المجدولة محلياً (Android Capacitor + Web Fallback)
  // ==============================================================
  var NOTIF_SETTINGS_KEY = 'tibyan_notification_settings';
  var NOTIF_CHANNEL_ID = 'seraj_reminders';
  var NOTIF_ID_BASE = 7000;
  var NOTIF_TEST_ID = 7999;
  var _webNotifTimers = [];
  var _notifRefreshTimer = null;
  var _notifListenersBound = false;

  function getNotificationSettings() {
    try {
      const raw = localStorage.getItem(NOTIF_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            enabled: !!parsed.enabled,
            morningTime: /^\d{2}:\d{2}$/.test(parsed.morningTime) ? parsed.morningTime : '05:30',
            reviewTime: /^\d{2}:\d{2}$/.test(parsed.reviewTime) ? parsed.reviewTime : '20:00'
          };
        }
      }
    } catch (_) { }
    return { enabled: false, morningTime: '05:30', reviewTime: '20:00' };
  }

  function saveNotificationSettings(settings) {
    try {
      localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) { }
  }

  function getCapacitorLocalNotifications() {
    if (typeof window === 'undefined' || !window.Capacitor) return null;
    const isNative = typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
    if (isNative && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) {
      return window.Capacitor.Plugins.LocalNotifications;
    }
    return null;
  }

  function parseNotifTimeHM(timeStr, defH, defM) {
    const parts = String(timeStr || '').split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    return {
      hour: (!isNaN(h) && h >= 0 && h <= 23) ? h : defH,
      minute: (!isNaN(m) && m >= 0 && m <= 59) ? m : defM
    };
  }

  function isNotificationRestDay(dateStr) {
    try {
      const routine = getRoutineForDate(dateStr);
      const res = isRoutineRestDay(routine);
      if (res && res.isRest) return true;
    } catch (_) { }
    const prof = getUserProfileSnapshot();
    if (prof && prof.schedule && Array.isArray(prof.schedule.offDays)) {
      const dayIdx = parseDate(dateStr).getDay();
      if (prof.schedule.offDays.includes(dayIdx)) return true;
    }
    return false;
  }

  function routeFromNotification(route) {
    if (typeof hideSettingsSubpages === 'function') {
      try { hideSettingsSubpages(); } catch (_) { }
    }
    if (typeof hideToolsSubpages === 'function') {
      try { hideToolsSubpages(); } catch (_) { }
    }

    if (route === 'kahf') {
      try { localStorage.setItem('tibyan_mushaf_page', '293'); } catch (_) { }
      if (window.MushafViewer && typeof window.MushafViewer.goToPage === 'function') {
        window.MushafViewer.goToPage(293, { noAnimation: true, instantJump: true, targetSurah: 18, targetAyah: 1 });
      } else if (window.MushafViewer && typeof window.MushafViewer.loadPage === 'function') {
        window.MushafViewer.loadPage(293, { noAnimation: true });
      }
      const mushafTabBtn = document.querySelector('.nav-item-btn[data-tab="view-mushaf"]');
      if (mushafTabBtn) mushafTabBtn.click();
      return;
    }

    const dailyTabBtn = document.querySelector('.nav-item-btn[data-tab="view-home"]');
    if (dailyTabBtn) dailyTabBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.routeFromNotification = routeFromNotification;

  async function ensureNotificationPermission(requestIfNeeded = true) {
    const capNotif = getCapacitorLocalNotifications();
    if (capNotif) {
      try {
        let perm = await capNotif.checkPermissions();
        if (perm && perm.display === 'granted') return true;
        if (!requestIfNeeded) return false;
        perm = await capNotif.requestPermissions();
        return !!(perm && perm.display === 'granted');
      } catch (err) {
        console.warn('Capacitor permission check error:', err);
        return false;
      }
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied' || !requestIfNeeded) return false;
      try {
        const res = await Notification.requestPermission();
        return res === 'granted';
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  function deliverWebNotification(title, body, route, tag) {
    const data = { route: route || 'daily', url: `./index.html?notifRoute=${encodeURIComponent(route || 'daily')}` };
    const opts = {
      body: body || '',
      icon: './assets/icon.svg',
      badge: './assets/icon.svg',
      tag: tag || 'seraj-reminder',
      data
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready
        .then(reg => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(title, opts);
          }
          throw new Error('SW showNotification unavailable');
        })
        .catch(() => {
          try {
            const n = new Notification(title, opts);
            n.onclick = () => {
              window.focus();
              n.close();
              routeFromNotification(route);
            };
          } catch (_) { }
        });
      return;
    }

    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, opts);
        n.onclick = () => {
          window.focus();
          n.close();
          routeFromNotification(route);
        };
      }
    } catch (_) { }
  }

  function buildSmartNotificationsQueue(settings) {
    const queue = [];
    const now = new Date();
    const minTriggerMs = now.getTime() + 3000;
    const morningHM = parseNotifTimeHM(settings.morningTime, 5, 30);
    const reviewHM = parseNotifTimeHM(settings.reviewTime, 20, 0);
    const todayStr = getTodayDateString();
    const baseToday = parseDate(todayStr);

    for (let offset = 0; offset < 14; offset++) {
      const targetDateObj = new Date(baseToday.getFullYear(), baseToday.getMonth(), baseToday.getDate() + offset, 12, 0, 0);
      const dateStr = formatDateISO(targetDateObj);
      const dayOfWeek = targetDateObj.getDay();
      const isRest = isNotificationRestDay(dateStr);

      if (!isRest) {
        const morningAt = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate(), morningHM.hour, morningHM.minute, 0);
        if (morningAt.getTime() > minTriggerMs) {
          queue.push({
            id: NOTIF_ID_BASE + offset * 4 + 0,
            tag: `seraj-morning-${dateStr}`,
            title: 'وردك الصباحي جاهز',
            body: 'ابدأ حفظك الجديد واربط ورد أمس قبل ما تنشغل بيومك.',
            at: morningAt,
            route: 'daily'
          });
        }

        const reviewAt = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate(), reviewHM.hour, reviewHM.minute, 0);
        if (reviewAt.getTime() > minTriggerMs) {
          queue.push({
            id: NOTIF_ID_BASE + offset * 4 + 1,
            tag: `seraj-review-${dateStr}`,
            title: 'موعد مراجعتك اليوم',
            body: 'حان وقت معاهدة أجزائك وتثبيت اللي في صدرك.',
            at: reviewAt,
            route: 'daily'
          });
        }

        const midnightAt = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate(), 22, 30, 0);
        const shouldAlertMidnight = (offset > 0) || !isDayCompleted(dateStr);
        if (shouldAlertMidnight && midnightAt.getTime() > minTriggerMs) {
          queue.push({
            id: NOTIF_ID_BASE + offset * 4 + 2,
            tag: `seraj-midnight-${dateStr}`,
            title: 'باقي وقت بسيط على نهاية اليوم',
            body: 'لا تفوّت ورد اليوم، باقي ساعة ونص قبل الساعة 12.',
            at: midnightAt,
            route: 'daily'
          });
        }
      }

      if (dayOfWeek === 5) {
        const fridayAt = new Date(targetDateObj.getFullYear(), targetDateObj.getMonth(), targetDateObj.getDate(), 9, 0, 0);
        if (fridayAt.getTime() > minTriggerMs) {
          queue.push({
            id: NOTIF_ID_BASE + offset * 4 + 3,
            tag: `seraj-kahf-${dateStr}`,
            title: 'جمعة مباركة',
            body: 'لا تنسَ قراءة سورة الكهف اليوم.',
            at: fridayAt,
            route: 'kahf'
          });
        }
      }
    }

    return queue;
  }

  async function rescheduleSmartNotifications() {
    _webNotifTimers.forEach(t => clearTimeout(t));
    _webNotifTimers = [];

    const settings = getNotificationSettings();
    const capNotif = getCapacitorLocalNotifications();

    if (capNotif) {
      try {
        const cancelList = [];
        for (let id = NOTIF_ID_BASE; id <= NOTIF_ID_BASE + 80; id++) {
          cancelList.push({ id });
        }
        try {
          const pending = await capNotif.getPending();
          if (pending && Array.isArray(pending.notifications)) {
            pending.notifications.forEach(n => {
              if (n.id >= NOTIF_ID_BASE && n.id < NOTIF_TEST_ID) {
                cancelList.push({ id: n.id });
              }
            });
          }
        } catch (_) { }
        if (cancelList.length) {
          await capNotif.cancel({ notifications: cancelList });
        }

        if (!settings.enabled) return;
        const granted = await ensureNotificationPermission(false);
        if (!granted) return;

        if (typeof capNotif.createChannel === 'function') {
          try {
            await capNotif.createChannel({
              id: NOTIF_CHANNEL_ID,
              name: 'تنبيهات سراج',
              description: 'تذكير أوقات الحفظ والمراجعة وسورة الكهف',
              importance: 4,
              visibility: 1
            });
          } catch (_) { }
        }

        const queue = buildSmartNotificationsQueue(settings);
        if (!queue.length) return;

        const nativeNotifs = queue.map(item => ({
          id: item.id,
          title: item.title,
          body: item.body,
          channelId: NOTIF_CHANNEL_ID,
          schedule: { at: item.at, allowWhileIdle: true },
          extra: { route: item.route }
        }));

        await capNotif.schedule({ notifications: nativeNotifs });
      } catch (err) {
        console.warn('Capacitor rescheduleSmartNotifications error:', err);
      }
      return;
    }

    // متصفح الويب كبديل تلقائي
    if (!settings.enabled) return;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;

    const queue = buildSmartNotificationsQueue(settings);
    const nowMs = Date.now();
    queue.forEach(item => {
      const delayMs = item.at.getTime() - nowMs;
      if (delayMs > 0 && delayMs <= 86400000) {
        const timerId = setTimeout(() => {
          // إعادة فحص شرط عدم اكتمال الورد قبل تنبيه منتصف الليل مباشرة
          if (item.tag && item.tag.startsWith('seraj-midnight-') && isDayCompleted(getTodayDateString())) {
            return;
          }
          deliverWebNotification(item.title, item.body, item.route, item.tag);
        }, delayMs);
        _webNotifTimers.push(timerId);
      }
    });
  }

  function scheduleNotificationRefresh() {
    clearTimeout(_notifRefreshTimer);
    _notifRefreshTimer = setTimeout(() => {
      rescheduleSmartNotifications();
    }, 350);
  }
  window.scheduleNotificationRefresh = scheduleNotificationRefresh;

  async function sendTestNotification() {
    const granted = await ensureNotificationPermission(true);
    if (!granted) {
      showToast('اسمح بالإشعارات من إعدادات جهازك أول');
      return;
    }

    const capNotif = getCapacitorLocalNotifications();
    const title = 'وردك الصباحي جاهز';
    const body = 'ابدأ حفظك الجديد واربط ورد أمس قبل ما تنشغل بيومك.';

    if (capNotif) {
      try {
        if (typeof capNotif.createChannel === 'function') {
          try {
            await capNotif.createChannel({
              id: NOTIF_CHANNEL_ID,
              name: 'تنبيهات سراج',
              description: 'تذكير أوقات الحفظ والمراجعة وسورة الكهف',
              importance: 4,
              visibility: 1
            });
          } catch (_) { }
        }
        await capNotif.schedule({
          notifications: [{
            id: NOTIF_TEST_ID,
            title,
            body,
            channelId: NOTIF_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 2000), allowWhileIdle: true },
            extra: { route: 'daily' }
          }]
        });
        showToast('بيوصلك تنبيه تجريبي بعد ثانيتين');
      } catch (err) {
        console.warn('Test Capacitor notification error:', err);
        showToast('ما قدرنا نرسل التنبيه التجريبي');
      }
      return;
    }

    deliverWebNotification(title, body, 'daily', 'seraj-test-notif');
    showToast('أرسلنا لك تنبيه تجريبي');
  }

  function syncNotificationSettingsUI() {
    const settings = getNotificationSettings();
    const toggle = document.getElementById('notifEnabledToggle');
    const morningInput = document.getElementById('notifMorningTimeInput');
    const reviewInput = document.getElementById('notifReviewTimeInput');
    const timeWrap = document.getElementById('notifTimeRowsWrap');

    if (toggle) toggle.checked = !!settings.enabled;
    if (morningInput) morningInput.value = settings.morningTime;
    if (reviewInput) reviewInput.value = settings.reviewTime;
    if (timeWrap) timeWrap.classList.toggle('is-disabled', !settings.enabled);
  }

  function initSmartNotifications() {
    syncNotificationSettingsUI();

    const toggle = document.getElementById('notifEnabledToggle');
    const morningInput = document.getElementById('notifMorningTimeInput');
    const reviewInput = document.getElementById('notifReviewTimeInput');
    const testBtn = document.getElementById('testNotificationBtn');

    if (toggle && !toggle.dataset.bound) {
      toggle.dataset.bound = '1';
      toggle.addEventListener('change', async () => {
        triggerHaptic(15);
        const settings = getNotificationSettings();
        if (toggle.checked) {
          const granted = await ensureNotificationPermission(true);
          if (!granted) {
            toggle.checked = false;
            settings.enabled = false;
            saveNotificationSettings(settings);
            syncNotificationSettingsUI();
            showToast('اسمح بالإشعارات أول عشان تشتغل التنبيهات');
            return;
          }
          settings.enabled = true;
          saveNotificationSettings(settings);
          syncNotificationSettingsUI();
          await rescheduleSmartNotifications();
          showToast('تم، فعّلنا لك التنبيهات');
        } else {
          settings.enabled = false;
          saveNotificationSettings(settings);
          syncNotificationSettingsUI();
          await rescheduleSmartNotifications();
          showToast('وقفنا التنبيهات');
        }
      });
    }

    if (morningInput && !morningInput.dataset.bound) {
      morningInput.dataset.bound = '1';
      morningInput.addEventListener('change', () => {
        const settings = getNotificationSettings();
        settings.morningTime = morningInput.value || '05:30';
        saveNotificationSettings(settings);
        scheduleNotificationRefresh();
        showToast('تم، حدّثنا وقت تنبيه الصباح');
      });
    }

    if (reviewInput && !reviewInput.dataset.bound) {
      reviewInput.dataset.bound = '1';
      reviewInput.addEventListener('change', () => {
        const settings = getNotificationSettings();
        settings.reviewTime = reviewInput.value || '20:00';
        saveNotificationSettings(settings);
        scheduleNotificationRefresh();
        showToast('تم، حدّثنا وقت تنبيه المراجعة');
      });
    }

    if (testBtn && !testBtn.dataset.bound) {
      testBtn.dataset.bound = '1';
      testBtn.addEventListener('click', () => {
        triggerHaptic(20);
        sendTestNotification();
      });
    }

    if (!_notifListenersBound) {
      _notifListenersBound = true;

      const capNotif = getCapacitorLocalNotifications();
      if (capNotif && typeof capNotif.addListener === 'function') {
        capNotif.addListener('localNotificationActionPerformed', (action) => {
          const extra = action && action.notification && action.notification.extra;
          const route = (extra && extra.route) || 'daily';
          routeFromNotification(route);
        });
      }

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data && event.data.type === 'SERAJ_NOTIFICATION_CLICK') {
            routeFromNotification(event.data.route || 'daily');
          }
        });
      }

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          scheduleNotificationRefresh();
        }
      });

      try {
        const urlParams = new URLSearchParams(window.location.search);
        const notifRoute = urlParams.get('notifRoute');
        if (notifRoute) {
          setTimeout(() => routeFromNotification(notifRoute), 280);
          urlParams.delete('notifRoute');
          const cleanSearch = urlParams.toString();
          const cleanUrl = window.location.pathname + (cleanSearch ? `?${cleanSearch}` : '') + window.location.hash;
          window.history.replaceState({}, '', cleanUrl);
        }
      } catch (_) { }
    }

    scheduleNotificationRefresh();
  }

  // تشغيل التهيئة تلقائياً عند تحميل الصفحة
  function initAppSubsystems() {
    initUnifiedPlanSettings();
    initSmartNotifications();
    const warmMushaf = () => {
      if (window.MushafViewer && typeof window.MushafViewer.prewarmIndex === 'function') {
        window.MushafViewer.prewarmIndex();
      }
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(warmMushaf, { timeout: 600 });
    } else {
      setTimeout(warmMushaf, 200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAppSubsystems);
  } else {
    initAppSubsystems();
  }

})();
