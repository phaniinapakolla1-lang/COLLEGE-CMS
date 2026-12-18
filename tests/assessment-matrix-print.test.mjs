import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAssessmentMatrixCollectionPrintHtml,
  buildAssessmentMatrixModel,
} from '../src/lib/assessmentMatrixUtils.ts';

function makeModel(prefix) {
  return buildAssessmentMatrixModel(
    [
      { id: prefix + '-a1', title: 'Pre-learning activity', category: 'Pre-Learning', due: '2026-12-10', maxMarks: 10 },
      { id: prefix + '-a2', title: 'Group discussion', category: 'Group Discussion', due: '2026-12-12', maxMarks: 20 },
    ],
    [
      { studentId: prefix + '-s1', roll: '001', name: 'Student One' },
      { studentId: prefix + '-s2', roll: '002', name: 'Student Two' },
    ],
    {
      [prefix + '-a1']: { [prefix + '-s1']: 8, [prefix + '-s2']: null },
      [prefix + '-a2']: { [prefix + '-s1']: 16, [prefix + '-s2']: 12 },
    }
  );
}

test('builds separate print matrices for each subject and class section', () => {
  const html = buildAssessmentMatrixCollectionPrintHtml(
    [
      { subjectLabel: 'DA101 — Data Analytics', classLabel: 'MCA · Section A', model: makeModel('a') },
      { subjectLabel: 'DB102 — Database Systems', classLabel: 'MCA · Section B', model: makeModel('b') },
    ],
    { collegeName: 'Aurora PG College', reportTitle: 'Assignment Analytics — Assessment Marks', filterSummary: 'Semester 2' }
  );

  assert.equal((html.match(/class="matrix-section/g) || []).length, 2);
  assert.match(html, /DA101 — Data Analytics/);
  assert.match(html, /DB102 — Database Systems/);
  assert.match(html, /MCA · Section A/);
  assert.match(html, /MCA · Section B/);
  assert.match(html, /Pre-Learning/);
  assert.match(html, /Group Discussion/);
  assert.match(html, /Maximum Marks/);
  assert.match(html, /break-before:page/);
  assert.match(html, /window\.print\(\)/);
});

test('escapes report metadata before inserting it into the print document', () => {
  const html = buildAssessmentMatrixCollectionPrintHtml(
    [{ subjectLabel: '<script>alert(1)</script>', classLabel: 'MCA & Section A', model: makeModel('safe') }],
    { collegeName: '<img src=x onerror=alert(1)>', filterSummary: 'A&B' }
  );

  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /A&amp;B/);
});

test('uses the saved college logo and subtitle in the PDF header', () => {
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  const html = buildAssessmentMatrixCollectionPrintHtml(
    [{ subjectLabel: 'DA101 — Data Analytics', classLabel: 'MCA · Section A', model: makeModel('logo') }],
    {
      collegeName: 'Aurora PG College',
      collegeSubtitle: 'Academic Portal · Ramanthapur',
      collegeLogoData: logo,
    }
  );

  assert.match(html, /class="college-logo"/);
  assert.ok(html.includes('src="' + logo + '"'));
  assert.match(html, /Aurora PG College/);
  assert.match(html, /Academic Portal · Ramanthapur/);
});

test('does not render non-image logo sources in the PDF header', () => {
  const html = buildAssessmentMatrixCollectionPrintHtml(
    [{ subjectLabel: 'DA101 — Data Analytics', classLabel: 'MCA · Section A', model: makeModel('invalid-logo') }],
    { collegeName: 'Aurora PG College', collegeLogoData: 'https://example.com/logo.svg' }
  );

  assert.doesNotMatch(html, /class="college-logo"/);
  assert.doesNotMatch(html, /logo\.svg/);
});
