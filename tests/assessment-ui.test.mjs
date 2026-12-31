import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, document, loadComponent, mount, setInputValue, click, settle } from './helpers/react-dom-harness.mjs';
import * as trainingState from '../src/lib/training-state.mjs';
import * as videoPlayback from '../src/lib/video-playback.mjs';

const views = [];
const restores = [];
afterEach(async () => {
  for (const view of views.splice(0)) await view.unmount();
  for (const restore of restores.splice(0).reverse()) restore();
});
after(() => dom.window.close());

const learner = { id: 2, name: 'Fixture learner', role: 'user' };
const baseTest = {
  id: 5, title: 'Fixture assessment', placementType: 'module', passPercentage: 80,
  answerLockMode: 'changeable', isAvailable: true, canSubmit: true,
  attemptsUsed: 0, attemptsRemaining: null, lockedAnswers: {},
  questions: [
    { id: 17, question: 'Select the first answer.', questionType: 'multiple_choice', options: ['Alpha', 'Beta'], points: 1 },
    { id: 29, question: 'Select the second answer.', questionType: 'multiple_choice', options: ['Gamma', 'Delta'], points: 1 },
  ],
};
const baseCourse = {
  id: 1, slug: 'assessment-fixture', title: 'Assessment training', icon: 'book',
  estimatedMinutes: 2, progressSeconds: 0, timeCompleted: false, testPassed: false,
  isCompleted: false, testRequired: true, sections: [], resources: [], test: baseTest,
};
const failedResult = {
  attemptNumber: 1, score: 50, earnedPoints: 1, totalPoints: 2, passPercentage: 80,
  passed: false, testPassed: false, timeCompleted: false, courseCompleted: false,
  attemptsUsed: 1, attemptsRemaining: null, lockedAnswers: {},
  questions: [
    { id: 17, question: 'Select the first answer.', answer: 'Alpha', correctAnswer: 'Alpha', isCorrect: true, points: 1, earnedPoints: 1 },
    { id: 29, question: 'Select the second answer.', answer: 'Delta', correctAnswer: 'Gamma', isCorrect: false, points: 1, earnedPoints: 0 },
  ],
};

function button(container, name) {
  return [...container.querySelectorAll('button')].find((element) => element.textContent.trim() === name);
}

async function renderCourse({ course = baseCourse, loadedTest = baseTest, submit, receipt, pdf, heartbeat, getCourse, startAttempt } = {}) {
  window.sessionStorage.clear();
  const originalConfirm = window.confirm;
  window.confirm = () => true;
  restores.push(() => { window.confirm = originalConfirm; });
  const submissions = [];
  const references = [];
  const lookups = [];
  const recordedTime = [];
  const content = {
    createSubmissionReference: () => '4d523a68-8cb3-4787-ae4b-0c3b85e183c2',
    getTrainingSubmission: async (id, reference) => { lookups.push({ id, reference }); return receipt ? receipt(id, reference) : null; },
    getTrainingCourse: getCourse || (async () => structuredClone(course)),
    getTrainingTest: async () => structuredClone(loadedTest),
    getTrainingTestById: async () => structuredClone(loadedTest),
    startTrainingAttempt: async (id) => startAttempt ? startAttempt(id) : null,
    submitTrainingTestById: async (id, answers, reference) => {
      references.push(reference);
      submissions.push({ id, answers: { ...answers } });
      return submit ? submit(id, answers) : { result: failedResult };
    },
    submitTrainingTest: async (_slug, answers) => ({ result: { ...failedResult, answers } }),
  };
  const CourseClient = await loadComponent('src/app/training/[slug]/CourseClient.jsx', {
    'next/link': ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children),
    'vidflowx': { VideoPlayer: React.forwardRef(function TestVideo({ src, onPlay }, _ref) { return React.createElement('video', { src, onPlay }); }) },
    'vidflowx/styles.css': {},
    '@/components/AuthGuard': ({ children }) => children,
    '@/components/PdfViewer': pdf || (() => null),
    '@/components/DocumentReaderCard': pdf || (() => null),
    '@/lib/auth': { getCurrentUser: () => learner },
    '@/lib/content': content,
    '@/lib/progress': { recordTime: async (...args) => {
      recordedTime.push(args);
      return heartbeat ? heartbeat(...args) : { courseSlug: course.slug, courseSeconds: 15, resourceId: args[3], resourceSeconds: 15, timeCompleted: false, testPassed: false, courseCompleted: false };
    } },
    '@/lib/translator': { translateToUrdu: async () => 'Fixture translation' },
    '@/lib/icons': { CourseIcon: () => React.createElement('svg') },
    '@/lib/training-state.mjs': trainingState,
    '@/lib/video-playback.mjs': videoPlayback,
  });
  const view = await mount(CourseClient, { slug: course.slug });
  views.push(view);
  await settle();
  return { ...view, submissions, recordedTime, references, lookups };
}

test('a module submission retains question IDs and shows full saved review', async () => {
  const view = await renderCourse();
  await click(view.container.querySelector('input[name="q-17-5"][value="Alpha"]'));
  await click(view.container.querySelector('input[name="q-29-5"][value="Delta"]'));
  await click(button(view.container, 'Submit test'));
  assert.deepEqual(view.submissions, [{ id: 5, answers: { 17: 'Alpha', 29: 'Delta' } }]);
  assert.match(view.container.textContent, /Score 50%/);
  assert.match(view.container.textContent, /Your answer: Delta/);
  assert.match(view.container.textContent, /Correct answer: Gamma/);
  assert.match(view.container.textContent, /Not passed/);
  await click(button(view.container, 'Retry test'));
  assert.equal(view.container.querySelectorAll('input[type="radio"]:checked').length, 0);
});

test('retry keeps prior locked values selected and editable new questions remain usable', async () => {
  const loadedTest = {
    ...baseTest, answerLockMode: 'lock', lockedAnswers: { 17: 'Alpha' },
    lastResult: failedResult, attemptsUsed: 1,
  };
  const view = await renderCourse({ loadedTest });
  await click(button(view.container, 'Retry test'));
  const frozen = view.container.querySelector('input[name="q-17-5"][value="Alpha"]');
  assert.equal(frozen.checked, true);
  assert.equal(frozen.closest('fieldset').disabled, true);
  const newAnswer = view.container.querySelector('input[name="q-29-5"][value="Delta"]');
  assert.equal(newAnswer.closest('fieldset').disabled, false);
  await click(newAnswer);
  await click(button(view.container, 'Submit test'));
  assert.deepEqual(view.submissions[0].answers, { 17: 'Alpha', 29: 'Delta' });
});

test('first submission locks answers in the UI immediately and does not offer a false retry', async () => {
  const loadedTest = { ...baseTest, answerLockMode: 'lock' };
  const view = await renderCourse({ loadedTest, submit: async (_id, answers) => ({ result: { ...failedResult, lockedAnswers: answers } }) });
  await click(view.container.querySelector('input[name="q-17-5"][value="Beta"]'));
  await click(view.container.querySelector('input[name="q-17-5"][value="Alpha"]'));
  await click(view.container.querySelector('input[name="q-29-5"][value="Delta"]'));
  await click(button(view.container, 'Submit test'));
  assert.equal(view.submissions.length, 1);
  assert.equal(button(view.container, 'Retry test'), undefined);
  assert.match(view.container.textContent, /Your submitted answers are locked/);
});

test('short-answer typing survives a failed submission and no automatic replay happens', async () => {
  const loadedTest = { ...baseTest, questions: [{ id: 91, question: 'Name the process.', questionType: 'short_answer', options: [], points: 1 }] };
  const view = await renderCourse({ loadedTest, submit: async () => { throw new Error('The response was interrupted. Reload to check your saved attempt.'); } });
  const input = view.container.querySelector('input[type="text"]');
  await setInputValue(input, 'Client communication');
  await click(button(view.container, 'Submit test'));
  await settle();
  assert.equal(view.submissions.length, 1);
  assert.deepEqual(view.submissions[0].answers, { 91: 'Client communication' });
  assert.equal(input.value, 'Client communication');
  assert.match(view.container.querySelector('[role="alert"]').textContent, /response was interrupted/);
});

test('malformed legacy options produce a clear disabled test instead of a module crash', async () => {
  const loadedTest = { ...baseTest, questions: [{ ...baseTest.questions[0], options: 'old double-encoded text' }] };
  const view = await renderCourse({ loadedTest });
  assert.match(view.container.querySelector('[role="alert"]').textContent, /question data is incomplete/);
  assert.equal(button(view.container, 'Submit test'), undefined);
  assert.equal(view.submissions.length, 0);
});

test('module tests can appear and disappear on refresh without changing hook order', async () => {
  let hasTest = false;
  const view = await renderCourse({ getCourse: async () => ({ ...baseCourse, test: hasTest ? baseTest : null }) });
  assert.equal(button(view.container, 'Submit test'), undefined);
  hasTest = true;
  await act(async () => { window.dispatchEvent(new CustomEvent('zd:content-change')); });
  await settle();
  assert.ok(button(view.container, 'Submit test'));
  hasTest = false;
  await act(async () => { window.dispatchEvent(new CustomEvent('zd:content-change')); });
  await settle();
  assert.equal(button(view.container, 'Submit test'), undefined);
});

test('PDF and image resource assessments use the same saved-result review', async () => {
  for (const type of ['pdf', 'image']) {
    const resourceTest = { ...baseTest, placementType: 'resource', resourceId: 10, lastResult: failedResult };
    const view = await renderCourse({
      course: { ...baseCourse, test: null, resources: [{ id: 10, type, title: 'Fixture resource', isUnlocked: true, url: '/fixture.png', tests: [resourceTest] }] },
      loadedTest: resourceTest,
    });
    assert.match(view.container.textContent, /Test after this resource/);
    assert.match(view.container.textContent, /Correct answer: Gamma/);
    await view.unmount();
    views.pop();
  }
});

function fakeClockAndVisibility() {
  let now = 0;
  let timerId = 1;
  let visibility = 'visible';
  const intervals = new Map();
  const originalInterval = window.setInterval;
  const originalClear = window.clearInterval;
  const originalNow = performance.now;
  const originalObserver = globalThis.IntersectionObserver;
  const visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  window.setInterval = (callback) => { const id = timerId++; intervals.set(id, callback); return id; };
  window.clearInterval = (id) => intervals.delete(id);
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.callback([{ target, isIntersecting: true, intersectionRatio: 1 }]); }
    disconnect() {}
  };
  restores.push(() => {
    window.setInterval = originalInterval;
    window.clearInterval = originalClear;
    Object.defineProperty(performance, 'now', { configurable: true, value: originalNow });
    if (visibilityDescriptor) Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
    else delete document.visibilityState;
    globalThis.IntersectionObserver = originalObserver;
  });
  return {
    async advance(seconds) {
      for (let index = 0; index < seconds; index++) {
        now += 1000;
        await act(async () => { for (const callback of intervals.values()) callback(); });
      }
      await settle();
    },
    async visibility(value) {
      visibility = value;
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      await settle();
    },
    intervals,
  };
}

test('one heartbeat credits a visible ready PDF once and pauses hidden or failed rendering', async () => {
  const clock = fakeClockAndVisibility();
  let ready;
  function Pdf({ resource, onReadyChange }) {
    React.useEffect(() => { ready = (value) => onReadyChange(resource.id, value); ready(false); return () => ready(false); }, [resource.id, onReadyChange]);
    return React.createElement('div', null, 'Reading fixture PDF');
  }
  const view = await renderCourse({
    course: { ...baseCourse, test: null, resources: [{ id: 10, type: 'pdf', title: 'Reading PDF', url: '/fixture.pdf', isUnlocked: true, requiredMinutes: 5 }] },
    pdf: Pdf,
  });
  assert.equal(clock.intervals.size, 1);
  await clock.advance(15);
  assert.equal(view.recordedTime.length, 0, 'Loading or failed PDF rendering must not earn time');
  await act(async () => ready(true));
  await clock.advance(15);
  assert.equal(view.recordedTime.length, 1);
  assert.equal(view.recordedTime[0][1], 15);
  assert.equal(view.recordedTime[0][3], 10);
  await clock.visibility('hidden');
  await clock.advance(30);
  assert.equal(view.recordedTime.length, 1);
  await clock.visibility('visible');
  await clock.advance(15);
  assert.equal(view.recordedTime.length, 2);
  await act(async () => ready(false));
  await clock.advance(15);
  assert.equal(view.recordedTime.length, 2);
});

test('saved resource time refreshes locked resources and updates nested progress', async () => {
  const clock = fakeClockAndVisibility();
  let reads = 0;
  const first = { id: 10, type: 'image', title: 'First image', url: '/first.png', isUnlocked: true, requiredMinutes: 1, progressSeconds: 45, isCompleted: false };
  const second = { id: 20, type: 'image', title: 'Next image', url: null, isUnlocked: false, requiredMinutes: 1, progressSeconds: 0 };
  const view = await renderCourse({
    course: { ...baseCourse, test: null },
    getCourse: async () => ({ ...baseCourse, test: null, resources: ++reads === 1 ? [first, second] : [{ ...first, progressSeconds: 60, isCompleted: true }, { ...second, url: '/second.png', isUnlocked: true }] }),
    heartbeat: async () => ({ courseSlug: baseCourse.slug, courseSeconds: 60, resourceId: 10, resourceSeconds: 60, timeCompleted: false, testPassed: false, courseCompleted: false }),
  });
  assert.equal(view.container.querySelector('img[src="/second.png"]'), null);
  await clock.advance(15);
  assert.equal(view.recordedTime.length, 1);
  assert.ok(reads >= 2);
  assert.ok(view.container.querySelector('img[src="/second.png"]'));
  assert.match(view.container.textContent, /1 of 2 resources completed/);
});

test('lost assessment acknowledgement is recovered by the same receipt without another POST', async () => {
  const view = await renderCourse({
    submit: async () => { throw Object.assign(new Error('Proxy response lost'), { status: 502 }); },
    receipt: async () => ({ ...failedResult, submissionId: '4d523a68-8cb3-4787-ae4b-0c3b85e183c2' }),
  });
  await click(view.container.querySelector('input[name="q-17-5"][value="Alpha"]'));
  await click(view.container.querySelector('input[name="q-29-5"][value="Delta"]'));
  await click(button(view.container, 'Submit test'));
  assert.equal(view.submissions.length, 1);
  assert.equal(view.lookups.length, 1);
  assert.equal(view.lookups[0].reference, view.references[0]);
  assert.match(view.container.textContent, /Score 50%/);
  assert.doesNotMatch(view.container.textContent, /Submission confirmation pending/);
});

test('uncertain submissions keep the original reference and freeze edits until reconciled', async () => {
  let attempts = 0;
  const view = await renderCourse({ submit: async () => {
    if (++attempts === 1) throw Object.assign(new Error('Unknown outcome'), { status: 503 });
    return { result: failedResult };
  } });
  await click(view.container.querySelector('input[name="q-17-5"][value="Alpha"]'));
  await click(view.container.querySelector('input[name="q-29-5"][value="Delta"]'));
  await click(button(view.container, 'Submit test'));
  assert.match(view.container.textContent, /Submission confirmation pending/);
  assert.ok(view.container.querySelector('input[name="q-17-5"][value="Beta"]').closest('fieldset').disabled);
  await click(button(view.container, 'Check saved attempt'));
  assert.equal(view.submissions.length, 1);
  await click(button(view.container, 'Resend same submission'));
  assert.equal(view.submissions.length, 2);
  assert.equal(view.references[0], view.references[1]);
  assert.deepEqual(view.submissions[0], view.submissions[1]);
});

test('mixed question formats submit canonical selections and leave descriptive marks pending', async () => {
  const mixed = { ...baseTest, questions: [
    { id: 17, question: 'Select applicable records', questionType: 'multiple_select', options: ['Ownership', 'Contract', 'Weather'], points: 4 },
    { id: 29, question: 'Verify ____ before payment', questionType: 'fill_blank', options: [], points: 2 },
    { id: 30, question: 'Explain the verification process', questionType: 'long_answer', options: [], points: 4 },
  ] };
  const view = await renderCourse({ course: {...baseCourse,test:mixed},loadedTest:mixed,submit:async()=>({result:{status:'pending_review',passed:null,score:null,earnedPoints:null,totalPoints:10,attemptsUsed:1,attemptsRemaining:null,questions:[]}}) });
  const checks=view.container.querySelectorAll('fieldset input[type="checkbox"]');
  await click(checks[0]);await click(checks[1]);
  await setInputValue(view.container.querySelector('fieldset input[type="text"]'),'Ownership');
  await setInputValue(view.container.querySelector('fieldset textarea'),'Check documents and retain records.');
  await click(button(view.container,'Submit test'));
  assert.equal(view.submissions.length,1);
  assert.deepEqual(view.submissions[0].answers,{17:'["Contract","Ownership"]',29:'Ownership',30:'Check documents and retain records.'});
  assert.match(view.container.textContent,/Awaiting manual review/);
  assert.doesNotMatch(view.container.textContent,/Score null%|Not passed/);
  assert.equal(button(view.container,'Retry test'),undefined);
});

test('timed questions are not displayed until a server-started attempt returns them', async () => {
  const waiting={...baseTest,durationMinutes:5,requiresStart:true,questions:[]};
  const view=await renderCourse({course:{...baseCourse,test:waiting},loadedTest:waiting,startAttempt:async()=>({...baseTest,durationMinutes:5,requiresStart:false,deadlineAt:new Date(Date.now()+300000).toISOString()})});
  assert.equal(view.container.querySelectorAll('fieldset input[type="radio"]').length,0);
  await click(button(view.container,'Start timed assessment'));
  assert.equal(view.container.querySelectorAll('fieldset input[type="radio"]').length,4);
  assert.match(view.container.textContent,/Time remaining:/);
});

test('switching to an approved Urdu assessment keeps canonical selections and the same question IDs', async () => {
  const loadedTest={...baseTest,translations:{ur:{title:'اردو امتحان',description:'ہدایات',questions:{17:{question:'پہلا جواب منتخب کریں۔',options:['الف','ب']},29:{question:'دوسرا جواب منتخب کریں۔',options:['ج','د']}}}}};
  const view=await renderCourse({loadedTest});
  await click(view.container.querySelector('input[name="q-17-5"][value="Alpha"]'));
  const select=view.container.querySelector('select[aria-label="Assessment language"]');
  assert.ok(select);
  await act(async()=>{select.value='ur';select.dispatchEvent(new window.Event('change',{bubbles:true}));});
  assert.match(view.container.textContent,/اردو امتحان/);
  assert.match(view.container.textContent,/پہلا جواب منتخب کریں/);
  assert.equal(view.container.querySelector('input[name="q-17-5"][value="Alpha"]').checked,true);
  await click(view.container.querySelector('input[name="q-29-5"][value="Delta"]'));
  await click(button(view.container,'Submit test'));
  assert.deepEqual(view.submissions[0],{id:5,answers:{17:'Alpha',29:'Delta'}});
});
