import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { React, act, dom, loadComponent, mount, click, setInputValue, settle } from './helpers/react-dom-harness.mjs';

const moduleData = { id: 42, slug: 'source-training', title: 'Source training', icon: 'book-open-check', estimated_minutes: 15, is_active: true, sections: [], resources: [] };
const resources = [
  { id: 31, type: 'pdf', source: 'upload', title: 'Ownership SOP', file_path: 'training/42/sop.pdf' },
  { id: 32, type: 'video', source: 'url', title: 'Site visit video', url: 'https://video.example/lesson' },
  { id: 33, type: 'image', source: 'upload', title: 'Office photo', file_path: 'training/42/office.jpg' },
  { id: 34, type: 'pdf', source: 'url', title: 'External brochure', url: 'https://files.example/brochure.pdf' },
];
const question = { id: 501, question: 'What should be verified before payment?', question_type: 'multiple_choice', options: ['Land ownership', 'The weather', 'Office furniture', 'The video title'], correct_answer: 'Land ownership', points: 1, sort_order: 1 };
const original = { id: 71, module_id: 42, title: 'Existing published test', placement_type: 'module', is_published: true, pass_percentage: 70, answer_lock_mode: 'lock', questions: [question] };
let view;

afterEach(async () => { if (view) await view.unmount(); view = null; });
after(() => dom.window.close());

function control(container, label, index = 0) {
  const matches = [...container.querySelectorAll('label')].filter((element) => element.textContent.trim().startsWith(label));
  const element = matches[index]?.querySelector('input,textarea,select');
  assert.ok(element, `Missing control ${label} at index ${index}`);
  return element;
}

function button(container, text, index = 0) {
  const element = [...container.querySelectorAll('button')].filter((item) => item.textContent.trim() === text)[index];
  assert.ok(element, `Missing button ${text} at index ${index}`);
  return element;
}

async function selectValue(select, value) {
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  await settle();
}

async function upload(input, file) {
  await act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  await settle();
}

async function editor({ tests = [original], failGeneration = false, initialTab = 'Test Section', uploadMode = null } = {}) {
  const state = { tests: structuredClone(tests), requests: [], uploadCalls: 0, receiptCalls: 0 };
  let resourceReads = 0;
  const savedResource = { id: 99, module_id: 42, type: 'pdf', source: 'upload', title: 'Confirmed lesson', required_minutes: 9, section_id: null };
  const content = {
    getAdminModule: async () => structuredClone(moduleData),
    getTrainingResources: async () => { if (++resourceReads > 1 && uploadMode) throw new Error('List refresh failed'); return structuredClone(resources); },
    uploadTrainingResource: async (options) => {
      state.uploadCalls += 1;
      options.onReference('e74fb3d5-9965-41ab-b05c-885a442f6832');
      assert.equal(options.requiredMinutes, 9);
      if (uploadMode === 'uncertain') throw Object.assign(new Error('Response lost'), { uploadOutcome: 'uncertain', requestId: 'e74fb3d5-9965-41ab-b05c-885a442f6832' });
      return { ...savedResource };
    },
    getUploadReceipt: async () => { state.receiptCalls += 1; return { ...savedResource }; },
    getAdminTrainingTest: async () => ({ tests: structuredClone(state.tests), test: null }),
    generateAdminTrainingTest: async (id, data) => {
      state.requests.push({ action: 'generate', id, data: structuredClone(data) });
      if (failGeneration) throw new Error('The AI service returned invalid questions. No test was created.');
      const draft = { id: 72, module_id: id, ...data, description: 'Draft from selected sources.', is_published: false, questions: [{ ...question, id: 502, training_test_id: 72 }] };
      state.tests.push(structuredClone(draft));
      return draft;
    },
    updateAdminTrainingTestById: async (id, data) => {
      state.requests.push({ action: 'updateById', id, data: structuredClone(data) });
      const current = state.tests.find((item) => item.id === id);
      assert.ok(current);
      Object.assign(current, data);
      return structuredClone(current);
    },
    deleteAdminTrainingTestById: async (id) => {
      state.requests.push({ action: 'deleteById', id });
      state.tests = state.tests.filter((item) => item.id !== id);
    },
    updateAdminTrainingTest: async () => { assert.fail('An identified draft must never update a different module-level test.'); },
    deleteAdminTrainingTest: async () => { assert.fail('An identified draft must never delete a different module-level test.'); },
    importPdfQuestions: async () => ({ questions: [{ question: 'What should the buyer do first?', question_type: 'multiple_choice', options: ['Verify ownership', 'Pay immediately'], correct_answer: '', answer_determined: false }] }),
    createTrainingQuestion: async (id, data) => {
      state.requests.push({ action: 'createQuestion', id, data: structuredClone(data) });
      const target = state.tests.find((item) => item.id === data.test_id);
      assert.ok(target, 'Question must target the selected test ID');
      const created = { ...data, id: 503, training_test_id: data.test_id };
      target.questions.push(created);
      return structuredClone(created);
    },
    updateTrainingQuestion: async (id) => { assert.fail(`An unsaved import must be created, not updated at ${id}.`); },
  };
  const Component = await loadComponent('src/app/admin/trainings/[id]/TrainingEditor.jsx', {
    '@/lib/content': content,
    '@/components/AiAssessmentPanel': () => null,
    '@/components/AiAssessmentReviews': () => null,
    '@/components/AssessmentResults': () => null,
    '@/lib/auth': { getCurrentUser: () => ({ id: 2, role: 'admin' }) },
    '@/lib/api': { getApiToken: () => 'test-token' },
    'next/link': ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children),
    '@/lib/icons': { courseIconOptions: ['book-open-check'], CourseIcon: () => React.createElement('span') },
  });
  view = await mount(Component, { identifier: '42' });
  await click(button(view.container, initialTab));
  return state;
}

test('editor reads caption uploads and uses exact draft IDs when publishing/deleting alongside an existing module test', async () => {
  const state = await editor();
  const container = view.container;
  assert.equal(button(container, 'Generate from PDFs / videos').disabled, true);
  assert.equal(control(container, 'External brochure').disabled, true);
  assert.equal([...container.querySelectorAll('label')].some((label) => label.textContent.includes('Office photo')), false);
  await setInputValue(control(container, 'Test title'), 'Draft from source documents');
  await selectValue(control(container, 'Answer selection'), 'lock');
  await click(control(container, 'Ownership SOP'));
  await click(control(container, 'Site visit video'));
  await setInputValue(control(container, 'Number of AI questions'), '1');
  await click(button(container, 'Generate from PDFs / videos'));
  assert.match(container.querySelector('[role="alert"]').textContent, /actual transcript or captions/);
  assert.deepEqual(state.requests, []);

  const captions = '1\n00:00:01,000 --> 00:00:10,000\nA buyer must verify land ownership before making a payment. Every visit should be recorded.\n';
  await upload(control(container, 'Or upload its transcript'), { name: 'lesson.srt', size: captions.length, text: async () => captions });
  assert.equal(control(container, 'Transcript for Site visit video').value, captions);
  await click(button(container, 'Generate from PDFs / videos'));
  assert.deepEqual(state.requests[0].data, {
    title: 'Draft from source documents', placement_type: 'module', source_resource_ids: [31, 32],
    video_transcripts: [{ resource_id: 32, text: captions }], count: 1, question_type: 'multiple_choice', pass_percentage: 70, answer_lock_mode: 'lock',
  });
  assert.match(container.textContent, /Created a draft/);
  assert.equal(control(container, 'Published to learners', 1).checked, false);

  await setInputValue(control(container, 'Test title', 2), 'Reviewed draft title');
  await setInputValue(control(container, 'Description', 2), 'Reviewed source material.');
  await setInputValue(control(container, 'Pass percentage', 2), '85');
  await selectValue(control(container, 'Answer selection', 2), 'changeable');
  await click(control(container, 'Published to learners', 1));
  await click(button(container, 'Save test', 1));
  assert.deepEqual(state.requests[1], { action: 'updateById', id: 72, data: { title: 'Reviewed draft title', description: 'Reviewed source material.', pass_percentage: 85, is_published: true, answer_lock_mode: 'changeable', placement_type: 'module', resource_id: null } });
  assert.deepEqual(state.tests[0], original);
  await click(button(container, 'Delete', 1));
  assert.deepEqual(state.requests[2], { action: 'deleteById', id: 72 });
  assert.deepEqual(state.tests, [original]);
});

test('AI provider errors retain selected sources and existing manual questions', async () => {
  const state = await editor({ failGeneration: true });
  const container = view.container;
  await click(control(container, 'Ownership SOP'));
  await click(button(container, 'Generate from PDFs / videos'));
  assert.match(container.querySelector('[role="alert"]').textContent, /No test was created/);
  assert.equal(control(container, 'Ownership SOP').checked, true);
  assert.deepEqual(state.tests, [original]);
  assert.equal([...container.querySelectorAll('button')].filter((item) => item.textContent.trim() === 'Save question').length, 1);
  assert.equal(button(container, 'Generate from PDFs / videos').disabled, false);
});

test('manual PDF imports require an explicit answer and create a persisted question on the selected test', async () => {
  const state = await editor({ tests: [{ ...original, placement_type: 'final' }] });
  const container = view.container;
  await upload(control(container, 'PDF document'), { name: 'questions.pdf' });
  await click(button(container, 'Analyze PDF'));
  await click(button(container, 'Add to test'));
  assert.match(container.textContent, /Unsaved import/);
  assert.equal(control(container, 'Correct option', 1).value, '');
  await selectValue(control(container, 'Correct option', 1), 'Verify ownership');
  await click(button(container, 'Save question', 1));
  assert.doesNotMatch(container.textContent, /Unsaved import/);
  assert.equal(state.requests.length, 1);
  assert.equal(state.requests[0].action, 'createQuestion');
  assert.equal(state.requests[0].data.test_id, 71);
  assert.equal(state.requests[0].data.correct_answer, 'Verify ownership');
  assert.equal(state.tests[0].questions.length, 2);
  assert.deepEqual(state.tests[0].questions[0], original.questions[0]);
});

async function selectPdfUpload(container) {
  await selectValue(control(container, 'Resource type'), 'pdf');
  await selectValue(control(container, 'Source'), 'upload');
  await setInputValue(control(container, 'Required learning time'), '9');
  await upload(control(container, 'Choose PDF document'), { name: 'lesson.pdf', size: 120 });
}

test('a confirmed upload stays successful and visible when the resource-list refresh fails', async () => {
  const state = await editor({ initialTab: 'Resources', uploadMode: 'confirmed' });
  await selectPdfUpload(view.container);
  // JSDOM's synthetic FileList does not satisfy native required-file validation.
  // Dispatch submit to test the actual React handler; browser coverage uses real files.
  await act(async () => { button(view.container, 'Add resource').closest('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await settle();
  assert.equal(state.uploadCalls, 1);
  assert.match(view.container.textContent, /Upload complete.*resource list could not be refreshed/i);
  assert.ok([...view.container.querySelectorAll('input')].some((input) => input.value === 'Confirmed lesson'));
  assert.equal(view.container.querySelector('[role="alert"]'), null);
});

test('the editor checks the pending upload reference without issuing a second mutation', async () => {
  const state = await editor({ initialTab: 'Resources', uploadMode: 'uncertain' });
  await selectPdfUpload(view.container);
  // JSDOM's synthetic FileList does not satisfy native required-file validation.
  // Dispatch submit to test the actual React handler; browser coverage uses real files.
  await act(async () => { button(view.container, 'Add resource').closest('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await settle();
  assert.match(view.container.textContent, /Pending upload reference/);
  await click(button(view.container, 'Check saved upload'));
  assert.equal(state.uploadCalls, 1);
  assert.equal(state.receiptCalls, 1);
  assert.match(view.container.textContent, /Upload recovered/);
  assert.doesNotMatch(view.container.textContent, /Pending upload reference/);
});
