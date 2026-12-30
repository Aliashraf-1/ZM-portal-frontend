const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const items = (value) => Array.isArray(value) ? value.filter(record) : [];
const text = (value, fallback = "") => typeof value === "string" ? value : fallback;
const number = (value, fallback = 0) => value != null && value !== "" && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;

export function answerMap(value) {
  if (!record(value) && !Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([key, answer]) => /^\d+$/.test(key) && (typeof answer === "string" || typeof answer === "number"))
    .map(([key, answer]) => [key, String(answer)]));
}

export function normalizeTest(value) {
  if (!record(value)) return null;
  const questions = items(value.questions).filter((question) => /^\d+$/.test(String(question.id ?? ""))).map((question) => ({
    ...question,
    question: text(question.question),
    questionType: text(question.questionType),
    options: Array.isArray(question.options) ? question.options.filter((option) => typeof option === "string") : [],
    points: number(question.points),
  }));
  const malformed = !Array.isArray(value.questions) || questions.length !== value.questions.length
    || questions.some((question) => !question.question || !["multiple_choice","multiple_select","true_false","fill_blank","short_answer","long_answer","scenario","case_study","practical","analytical"].includes(question.questionType)
      || (["multiple_choice","multiple_select"].includes(question.questionType) && question.options.length < 2));
  return {
    ...value,
    title: text(value.title, "Knowledge check"),
    description: text(value.description),
    questions,
    passPercentage: number(value.passPercentage),
    answerLockMode: value.answerLockMode === "lock" ? "lock" : "changeable",
    configurationError: text(value.configurationError) || (value.isAvailable === false || value.requiresStart === true ? "" : malformed
      ? "The question data is incomplete. Please reload this test or contact an administrator."
      : questions.length === 0 ? "This test has no questions yet. Please contact an administrator." : ""),
    lockedAnswers: answerMap(value.lockedAnswers),
  };
}

function resources(value) {
  return items(value).map((resource) => ({
    ...resource,
    title: text(resource.title, "Learning resource"),
    requiredMinutes: number(resource.requiredMinutes),
    progressSeconds: number(resource.progressSeconds),
    tests: items(resource.tests).map(normalizeTest),
  }));
}

export function normalizeCourse(value) {
  if (!record(value) || !text(value.slug)) return null;
  const sections = items(Array.isArray(value.sections) ? value.sections : value.subsections).map((section) => ({
    ...section,
    title: text(section.title),
    content: text(section.content),
    progressSeconds: number(section.progressSeconds),
    resources: resources(section.resources),
    tests: items(section.tests).map(normalizeTest),
  }));
  return {
    ...value,
    title: text(value.title, "Training module"),
    heroHeading: text(value.heroHeading),
    heroDescription: text(value.heroDescription),
    overview: text(value.overview),
    resources: resources(value.resources),
    sections,
    subsections: sections,
    test: normalizeTest(value.test),
    finalTest: normalizeTest(value.finalTest),
  };
}

/** Apply saved counters without guessing whether another resource has become authorized. */
export function applyTrainingHeartbeat(course, saved) {
  if (!course || !record(saved) || (saved.courseSlug && saved.courseSlug !== course.slug)) return course;
  const updateResources = (list) => list.map((resource) => {
    if (saved.resourceId == null || String(resource.id) !== String(saved.resourceId)) return resource;
    const seconds = number(saved.resourceSeconds, resource.progressSeconds);
    return { ...resource, progressSeconds: seconds, isCompleted: typeof saved.resourceCompleted === 'boolean' ? saved.resourceCompleted : seconds >= resource.requiredMinutes * 60 };
  });
  const sections = course.sections.map((section) => ({
    ...section,
    resources: updateResources(section.resources),
    ...(saved.sectionSlug === section.slug && saved.sectionSeconds != null ? {
      progressSeconds: number(saved.sectionSeconds),
      isCompleted: typeof saved.sectionCompleted === 'boolean' ? saved.sectionCompleted : section.isCompleted,
    } : {}),
  }));
  return {
    ...course,
    progressSeconds: number(saved.courseSeconds, course.progressSeconds),
    timeCompleted: typeof saved.timeCompleted === "boolean" ? saved.timeCompleted : course.timeCompleted,
    testPassed: typeof saved.testPassed === "boolean" ? saved.testPassed : course.testPassed,
    isCompleted: typeof saved.courseCompleted === "boolean" ? saved.courseCompleted : course.isCompleted,
    resources: updateResources(course.resources),
    sections,
    subsections: sections,
  };
}

export function needsTrainingRefresh(course, saved) {
  if (!course || !record(saved)) return false;
  if (!course.timeCompleted && saved.timeCompleted) return true;
  if (!course.testPassed && saved.testPassed) return true;
  if (saved.sectionCompleted && course.sections.some((section)=>section.slug===saved.sectionSlug&&!section.isCompleted)) return true;
  if (!course.isCompleted && saved.courseCompleted) return true;
  const all = [...course.resources, ...course.sections.flatMap((section) => section.resources)];
  const resource = all.find((item) => String(item.id) === String(saved.resourceId));
  return Boolean(resource && !resource.isCompleted && (saved.resourceCompleted === true || (saved.resourceCompleted == null && number(saved.resourceSeconds) >= resource.requiredMinutes * 60)));
}
