import { expect, test } from '@playwright/test';

const admin = { id: 1, name: 'Test administrator', email: 'admin@example.test', role: 'admin', roles: [] };
const moduleData = { id: 42, slug: 'source-training', title: 'Source training', icon: 'book-open-check', estimated_minutes: 15, sections: [], resources: [] };
const resources = [
  { id: 31, type: 'pdf', source: 'upload', title: 'Ownership SOP', file_path: 'training/42/sop.pdf' },
  { id: 32, type: 'video', source: 'url', title: 'Site visit video', url: 'https://video.example/lesson' },
  { id: 33, type: 'image', source: 'upload', title: 'Office photo', file_path: 'training/42/office.jpg' },
  { id: 34, type: 'pdf', source: 'url', title: 'External brochure', url: 'https://files.example/brochure.pdf' },
];
const validQuestion = { id: 501, question: 'What should be verified before a payment?', question_type: 'multiple_choice', options: ['Land ownership', 'The weather', 'The office furniture', 'The video title'], correct_answer: 'Land ownership', points: 1, sort_order: 1 };

async function setupEditor(page, { initialTests = [], onRequest } = {}) {
  const state = { tests: structuredClone(initialTests), requests: [] };
  await page.addInitScript((user) => {
    localStorage.setItem('zd_auth', JSON.stringify({ token: 'local-test-token', user }));
  }, admin);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (onRequest && await onRequest({ route, path, method, request, state })) return;
    if (path === '/api/auth/me') return route.fulfill({ json: { user: admin } });
    if (path === '/api/admin/training-modules/42') return route.fulfill({ json: { module: moduleData } });
    if (path === '/api/admin/training-modules/42/resources') return route.fulfill({ json: { resources } });
    if (path === '/api/admin/training-modules/42/test' && method === 'GET') return route.fulfill({ json: { tests: state.tests, test: null } });
    return route.fulfill({ status: 404, json: { message: `Unmocked editor endpoint: ${path}` } });
  });
  await page.goto('/admin/trainings/42');
  await page.getByRole('tab', { name: 'Test Section', exact: true }).click();
  return state;
}

test('AI generation sends selected PDF/video sources and captions, then supports review and publishing without input crashes', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const state = await setupEditor(page, { onRequest: async ({ route, path, method, request, state }) => {
    if (path === '/api/admin/training-modules/42/test/generate') {
      const data = request.postDataJSON();
      state.requests.push({ path, method, data });
      const draft = { id: 71, module_id: 42, ...data, description: 'Generated from selected resources.', is_published: false, questions: [{ ...validQuestion, training_test_id: 71 }] };
      state.tests.push(draft);
      await route.fulfill({ status: 201, json: { test: draft } });
      return true;
    }
    if (path === '/api/admin/training-tests/71' && method === 'PUT') {
      const data = request.postDataJSON();
      state.requests.push({ path, method, data });
      Object.assign(state.tests[0], data);
      await route.fulfill({ json: { test: state.tests[0] } });
      return true;
    }
    return false;
  } });

  const generate = page.getByRole('button', { name: 'Generate from PDFs / videos', exact: true });
  await expect(generate).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /External brochure/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /Office photo/ })).toHaveCount(0);
  await page.getByLabel('Test title', { exact: true }).fill('Verified sources test');
  await page.getByLabel('Placement', { exact: true }).selectOption('final');
  await page.getByLabel('Answer selection', { exact: true }).selectOption('lock');
  await page.getByRole('checkbox', { name: /Ownership SOP/ }).check();
  await page.getByRole('checkbox', { name: /Site visit video/ }).check();
  await page.getByLabel('Number of AI questions', { exact: true }).fill('1');
  await generate.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Add the actual transcript or captions');
  expect(state.requests).toHaveLength(0);

  const captions = '1\n00:00:01,000 --> 00:00:10,000\nA buyer must verify land ownership before making a payment. Every site visit must be recorded.\n';
  await page.getByLabel('Or upload its transcript / captions (.txt, .vtt, .srt)', { exact: true }).setInputFiles({ name: 'lesson.srt', mimeType: 'text/plain', buffer: Buffer.from(captions) });
  await expect(page.getByLabel('Transcript for Site visit video', { exact: true })).toHaveValue(captions);
  await generate.click();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  expect(state.requests[0].data).toMatchObject({
    title: 'Verified sources test', placement_type: 'final', source_resource_ids: [31, 32],
    video_transcripts: [{ resource_id: 32, text: captions }], count: 1, question_type: 'multiple_choice', answer_lock_mode: 'lock',
  });

  await page.getByLabel('Test title', { exact: true }).nth(1).fill('Reviewed resource test');
  await page.getByLabel('Description', { exact: true }).fill('Reviewed against the selected SOP and video.');
  await page.getByLabel('Pass percentage', { exact: true }).nth(1).fill('85');
  await page.getByLabel('Placement', { exact: true }).nth(1).selectOption('resource');
  await page.getByLabel('Appears after', { exact: true }).selectOption('31');
  await page.getByLabel('Answer selection', { exact: true }).nth(1).selectOption('changeable');
  await page.getByRole('checkbox', { name: /^Published to learners/ }).check();
  await page.getByRole('button', { name: 'Save test', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'published to learners' })).toBeVisible();
  expect(state.requests[1].data).toMatchObject({ title: 'Reviewed resource test', placement_type: 'resource', resource_id: 31, pass_percentage: 85, is_published: true, answer_lock_mode: 'changeable' });
  expect(errors).toEqual([]);
});

test('a failed AI request shows its error, keeps existing tests and retains selected source inputs', async ({ page }) => {
  const existing = { id: 71, title: 'Existing manual test', placement_type: 'final', pass_percentage: 70, answer_lock_mode: 'changeable', is_published: true, questions: [validQuestion] };
  await setupEditor(page, { initialTests: [existing], onRequest: async ({ route, path }) => {
    if (path !== '/api/admin/training-modules/42/test/generate') return false;
    await route.fulfill({ status: 502, json: { message: 'The AI service returned invalid questions. No test was created.' } });
    return true;
  } });
  await page.getByRole('checkbox', { name: /Ownership SOP/ }).check();
  await page.getByRole('button', { name: 'Generate from PDFs / videos', exact: true }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('No test was created');
  await expect(page.getByRole('heading', { name: 'Existing manual test', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Ownership SOP/ })).toBeChecked();
  await expect(page.getByText('Draft', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save question', exact: true })).toHaveCount(1);
});

test('imported PDF questions are reviewed and persisted to the selected test instead of PUT to temporary IDs', async ({ page }) => {
  const existing = { id: 71, title: 'Selected final test', placement_type: 'final', pass_percentage: 70, answer_lock_mode: 'changeable', is_published: true, questions: [{ ...validQuestion, training_test_id: 71 }] };
  const state = await setupEditor(page, { initialTests: [existing], onRequest: async ({ route, path, method, request, state }) => {
    if (path === '/api/admin/training-modules/42/test/import-pdf') {
      await route.fulfill({ json: { questions: [{ question: 'What should the buyer do first?', question_type: 'multiple_choice', options: ['Verify ownership', 'Pay immediately'], correct_answer: '', answer_determined: false }], count: 1 } });
      return true;
    }
    if (path === '/api/admin/training-modules/42/test/questions' && method === 'POST') {
      const data = request.postDataJSON();
      state.requests.push({ path, method, data });
      const question = { ...data, id: 502, training_test_id: data.test_id };
      state.tests[0].questions.push(question);
      await route.fulfill({ status: 201, json: { question } });
      return true;
    }
    if (path.includes('/training-questions/import-')) throw new Error('An unsaved import must never be sent to an update URL.');
    return false;
  } });
  await page.getByLabel('PDF document', { exact: true }).setInputFiles({ name: 'questions.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-test-fixture') });
  await page.getByRole('button', { name: 'Analyze PDF', exact: true }).click();
  await expect(page.getByText('Answer not detected — review and set before saving', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add to test', exact: true }).click();
  await expect(page.getByText('Unsaved import', { exact: true })).toBeVisible();
  await page.getByLabel('Correct option', { exact: true }).last().selectOption('Verify ownership');
  await page.getByRole('button', { name: 'Save question', exact: true }).last().click();
  await expect(page.getByText('Unsaved import', { exact: true })).toHaveCount(0);
  expect(state.requests).toHaveLength(1);
  expect(state.requests[0].data).toMatchObject({ test_id: 71, correct_answer: 'Verify ownership', question: 'What should the buyer do first?' });
  await page.reload();
  await page.getByRole('tab', { name: 'Test Section', exact: true }).click();
  await expect(page.getByLabel('Question text', { exact: true }).last()).toHaveValue('What should the buyer do first?');
  await expect(page.getByRole('button', { name: 'Save question', exact: true })).toHaveCount(2);
});
