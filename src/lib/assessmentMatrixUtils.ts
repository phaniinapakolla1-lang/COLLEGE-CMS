/**
 * Pure Category-Wise Assessment Marks Matrix model, A4 print builder,
 * and styled Excel (.xlsx) workbook exporter for V5.6.1 Baseline (v5.6.6 — Phase 5).
 */

export const DEFAULT_ASSESSMENT_CATEGORIES = [
  'Pre-Learning',
  'Peer Assessment',
  'Pre-Learning Assignment',
  'Written Test',
  'WSQ / Concept Map',
  'Assignment',
  'Case Study',
  'Group Discussion',
  'Team Project',
] as const;

export interface MatrixAssignmentItem {
  id: string;
  title: string;
  category: string;
  due: string;
  maxMarks: number;
}

export interface MatrixStudentItem {
  studentId: string;
  roll: string;
  name: string;
}

export interface MatrixCategoryGroup {
  category: string;
  assignments: MatrixAssignmentItem[];
  maxTotal: number;
}

export interface AssessmentMatrixModel {
  categories: MatrixCategoryGroup[];
  assignments: MatrixAssignmentItem[];
  students: Array<{
    studentId: string;
    roll: string;
    name: string;
    marksByAssignment: Record<string, number | null>;
    categoryTotals: Record<string, number>;
    grandTotal: number;
  }>;
  grandMax: number;
}

export function normalizeAssessmentCategory(selected: string, custom: string): string {
  const raw = selected === '__custom__' ? custom : selected;
  const trimmed = String(raw || '').trim();
  return trimmed || 'Assignment';
}

export function buildAssessmentMatrixModel(
  assignments: MatrixAssignmentItem[],
  students: MatrixStudentItem[],
  marksLookup: Record<string, Record<string, number | null>> // assignmentId -> studentId -> marks
): AssessmentMatrixModel {
  const sortedAssignments = [...assignments].sort(
    (a, b) =>
      (a.category || 'Assignment').localeCompare(b.category || 'Assignment') ||
      (a.due || '').localeCompare(b.due || '') ||
      a.title.localeCompare(b.title)
  );

  const catNames = Array.from(new Set(sortedAssignments.map((a) => (a.category || 'Assignment').trim() || 'Assignment')));
  const categories: MatrixCategoryGroup[] = catNames.map((cat) => {
    const items = sortedAssignments.filter((a) => ((a.category || 'Assignment').trim() || 'Assignment') === cat);
    return {
      category: cat,
      assignments: items,
      maxTotal: items.reduce((sum, item) => sum + Number(item.maxMarks || 0), 0),
    };
  });

  const grandMax = sortedAssignments.reduce((sum, a) => sum + Number(a.maxMarks || 0), 0);

  const sortedStudents = [...students].sort(
    (a, b) => a.roll.localeCompare(b.roll) || a.name.localeCompare(b.name)
  );

  const matrixStudents = sortedStudents.map((stu) => {
    const marksByAssignment: Record<string, number | null> = {};
    const categoryTotals: Record<string, number> = {};
    let grandTotal = 0;

    for (const grp of categories) {
      let catSum = 0;
      for (const asg of grp.assignments) {
        const val = marksLookup[asg.id]?.[stu.studentId];
        const num = val !== null && val !== undefined && Number.isFinite(Number(val)) ? Number(val) : null;
        marksByAssignment[asg.id] = num;
        if (num !== null) {
          catSum += num;
          grandTotal += num;
        }
      }
      categoryTotals[grp.category] = Math.round(catSum * 100) / 100;
    }

    return {
      studentId: stu.studentId,
      roll: stu.roll,
      name: stu.name,
      marksByAssignment,
      categoryTotals,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  });

  return {
    categories,
    assignments: sortedAssignments,
    students: matrixStudents,
    grandMax,
  };
}

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildAssessmentMatrixPrintHtml(
  model: AssessmentMatrixModel,
  meta: { collegeName: string; classLabel: string }
): string {
  const catHeaders = model.categories
    .map((g) => `<th colspan="${g.assignments.length + 1}" class="category">${escapeHtml(g.category)}</th>`)
    .join('');

  const subHeaders = model.categories
    .map(
      (g) =>
        g.assignments
          .map(
            (a) =>
              `<th>${escapeHtml(a.title)}<br><small>${escapeHtml(a.due)} · Max ${a.maxMarks}</small></th>`
          )
          .join('') + '<th>Subtotal</th>'
    )
    .join('');

  const bodyRows = model.students
    .map((stu) => {
      const cells = model.categories
        .map(
          (g) =>
            g.assignments
              .map((a) => `<td>${stu.marksByAssignment[a.id] ?? '—'}</td>`)
              .join('') + `<td><strong>${stu.categoryTotals[g.category] ?? 0}</strong></td>`
        )
        .join('');
      return `<tr><td>${escapeHtml(stu.roll)}</td><td>${escapeHtml(stu.name)}</td>${cells}<td><strong>${stu.grandTotal}</strong></td><td>${model.grandMax}</td></tr>`;
    })
    .join('');

  const maxCells = model.categories
    .map(
      (g) =>
        g.assignments.map((a) => `<th>${a.maxMarks}</th>`).join('') + `<th>${g.maxTotal}</th>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Assessment Marks Matrix — ${escapeHtml(meta.classLabel)}</title>
  <style>
    body { font: 12px Arial, sans-serif; color: #0f172a; margin: 20px; }
    h1 { text-align: center; font-size: 18px; margin: 0 0 4px; }
    .meta { text-align: center; color: #475569; margin-bottom: 14px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #475569; padding: 6px 5px; text-align: center; }
    th { background: #f1f5f9; }
    th.category { background: #dbeafe; font-weight: 700; }
    td:nth-child(2), th:nth-child(2) { text-align: left; }
    tfoot th { background: #f1f5f9; font-weight: 700; }
    @media print { @page { size: landscape; margin: 10mm; } thead { display: table-header-group; } tr { break-inside: avoid; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(meta.collegeName || 'College ERP')} — Assessment Marks Matrix</h1>
  <div class="meta">${escapeHtml(meta.classLabel)} · Generated on ${escapeHtml(new Date().toLocaleString())}</div>
  <table>
    <thead>
      <tr><th rowspan="2">Roll</th><th rowspan="2">Student Name</th>${catHeaders}<th rowspan="2">Total</th><th rowspan="2">Max</th></tr>
      <tr>${subHeaders}</tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr><th colspan="2">Maximum Marks</th>${maxCells}<th>${model.grandMax}</th><th>${model.grandMax}</th></tr>
    </tfoot>
  </table>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;
}

export async function exportAssessmentMatrixXlsx(
  model: AssessmentMatrixModel,
  meta: { collegeName: string; classLabel: string; fileName?: string }
): Promise<void> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = meta.collegeName || 'College ERP';
  wb.created = new Date();
  wb.title = 'Assessment Marks Matrix';

  const ws = wb.addWorksheet('Assessment Marks', {
    views: [{ state: 'frozen', ySplit: 5, xSplit: 2 }],
  });

  const totalCols =
    2 +
    model.categories.reduce((sum, g) => sum + g.assignments.length + 1, 0) +
    2;

  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `${meta.collegeName || 'College ERP'} — Assessment Marks Matrix`;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  ws.getRow(1).height = 24;

  ws.mergeCells(2, 1, 2, totalCols);
  const subCell = ws.getCell(2, 1);
  subCell.value = `${meta.classLabel} · Generated: ${new Date().toLocaleString()}`;
  subCell.font = { size: 10, color: { argb: 'FF475569' } };
  ws.getRow(2).height = 18;

  ws.addRow([]);

  // Row 4: Category merged headers; Row 5: Activity titles + Subtotals
  const row4 = ws.getRow(4);
  const row5 = ws.getRow(5);
  row4.height = 22;
  row5.height = 28;

  ws.mergeCells(4, 1, 5, 1);
  ws.getCell(4, 1).value = 'Roll';
  ws.mergeCells(4, 2, 5, 2);
  ws.getCell(4, 2).value = 'Student Name';

  let colIdx = 3;
  for (const grp of model.categories) {
    const span = grp.assignments.length + 1;
    ws.mergeCells(4, colIdx, 4, colIdx + span - 1);
    ws.getCell(4, colIdx).value = grp.category;

    for (const asg of grp.assignments) {
      ws.getCell(5, colIdx).value = `${asg.title} (Max ${asg.maxMarks})`;
      colIdx += 1;
    }
    ws.getCell(5, colIdx).value = `${grp.category} Subtotal`;
    colIdx += 1;
  }

  ws.mergeCells(4, colIdx, 5, colIdx);
  ws.getCell(4, colIdx).value = 'Total';
  ws.mergeCells(4, colIdx + 1, 5, colIdx + 1);
  ws.getCell(4, colIdx + 1).value = 'Maximum';

  for (const rNum of [4, 5]) {
    const r = ws.getRow(rNum);
    for (let c = 1; c <= totalCols; c++) {
      const cell = r.getCell(c);
      cell.font = { bold: true, size: 10.5, color: { argb: rNum === 4 ? 'FFFFFFFF' : 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rNum === 4 ? 'FF1E3A8A' : 'FFE2E8F0' },
      };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    }
  }

  // Student rows
  for (const stu of model.students) {
    const vals: Array<string | number | null> = [stu.roll, stu.name];
    for (const grp of model.categories) {
      for (const asg of grp.assignments) {
        vals.push(stu.marksByAssignment[asg.id] ?? null);
      }
      vals.push(stu.categoryTotals[grp.category] ?? 0);
    }
    vals.push(stu.grandTotal, model.grandMax);
    const added = ws.addRow(vals);
    added.eachCell((cell, cNum) => {
      cell.font = { size: 10.5 };
      cell.alignment = { vertical: 'middle', horizontal: cNum === 2 ? 'left' : 'center' };
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
        left: { style: 'hair', color: { argb: 'FFCBD5E1' } },
        right: { style: 'hair', color: { argb: 'FFCBD5E1' } },
      };
    });
  }

  // Footer Maximum Marks row
  const maxVals: Array<string | number> = ['', 'Maximum Marks'];
  for (const grp of model.categories) {
    for (const asg of grp.assignments) maxVals.push(asg.maxMarks);
    maxVals.push(grp.maxTotal);
  }
  maxVals.push(model.grandMax, model.grandMax);
  const footRow = ws.addRow(maxVals);
  footRow.eachCell((cell, cNum) => {
    cell.font = { bold: true, size: 10.5 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { vertical: 'middle', horizontal: cNum === 2 ? 'left' : 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FF94A3B8' } },
      right: { style: 'thin', color: { argb: 'FF94A3B8' } },
    };
  });

  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 26;
  for (let c = 3; c <= totalCols; c++) {
    ws.getColumn(c).width = 16;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = (meta.fileName || 'assessment-marks-matrix.xlsx').replace(/[^a-zA-Z0-9._-]+/g, '-');
  a.download = safeName.endsWith('.xlsx') ? safeName : `${safeName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


export interface AssessmentMatrixPrintSection {
  subjectLabel: string;
  classLabel: string;
  model: AssessmentMatrixModel;
}

/**
 * Reuses the existing assessment-matrix data model and standalone A4 print flow,
 * but renders one independent subject/class/section table per section.
 */
export function buildAssessmentMatrixCollectionPrintHtml(
  sections: AssessmentMatrixPrintSection[],
  meta: { collegeName: string; collegeLogoData?: string; collegeSubtitle?: string; reportTitle?: string; filterSummary?: string }
): string {
  const sectionHtml = sections.map((section, index) => {
    const model = section.model;
    const categoryHeaders = model.categories.map((group) =>
      '<th colspan="' + (group.assignments.length + 1) + '" class="category">' +
      escapeHtml(group.category) + '</th>'
    ).join('');
    const assignmentHeaders = model.categories.map((group) =>
      group.assignments.map((assignment) =>
        '<th>' + escapeHtml(assignment.title) + '<br><small>' +
        escapeHtml(assignment.due || '—') + ' · Max ' + Number(assignment.maxMarks || 0) +
        '</small></th>'
      ).join('') + '<th>Subtotal</th>'
    ).join('');
    const bodyRows = model.students.map((student) => {
      const cells = model.categories.map((group) =>
        group.assignments.map((assignment) =>
          '<td>' + (student.marksByAssignment[assignment.id] ?? '—') + '</td>'
        ).join('') + '<td><strong>' + (student.categoryTotals[group.category] ?? 0) + '</strong></td>'
      ).join('');
      return '<tr><td>' + escapeHtml(student.roll) + '</td><td>' +
        escapeHtml(student.name) + '</td>' + cells + '<td><strong>' +
        student.grandTotal + '</strong></td><td>' + model.grandMax + '</td></tr>';
    }).join('');
    const maxCells = model.categories.map((group) =>
      group.assignments.map((assignment) =>
        '<th>' + Number(assignment.maxMarks || 0) + '</th>'
      ).join('') + '<th>' + group.maxTotal + '</th>'
    ).join('');
    const totalColumns = model.assignments.length + model.categories.length + 4;
    return '<section class="matrix-section' + (index === 0 ? ' first-section' : '') + '">' +
      '<h2>' + escapeHtml(section.subjectLabel || 'Subject') + '</h2>' +
      '<div class="section-meta">' + escapeHtml(section.classLabel) + '</div>' +
      '<table><thead><tr><th rowspan="2">Roll</th><th rowspan="2">Student Name</th>' +
      categoryHeaders + '<th rowspan="2">Total</th><th rowspan="2">Max</th></tr>' +
      '<tr>' + assignmentHeaders + '</tr></thead><tbody>' +
      (bodyRows || '<tr><td colspan="' + totalColumns + '">No student records in this section.</td></tr>') +
      '</tbody><tfoot><tr><th colspan="2">Maximum Marks</th>' + maxCells +
      '<th>' + model.grandMax + '</th><th>' + model.grandMax +
      '</th></tr></tfoot></table>' +
      '<p class="matrix-note">A dash (—) means no marks are recorded for that assignment. Category subtotals and grand total include recorded marks only.</p>' +
      '</section>';
  }).join('');

  const title = meta.reportTitle || 'Assignment Analytics — Marks Report';
  const filters = meta.filterSummary
    ? '<div class="filter-summary"><strong>Applied filters:</strong> ' + escapeHtml(meta.filterSummary) + '</div>'
    : '';
  // College logos are saved by the branding screen as validated PNG/JPEG/WebP data URIs.
  const logoData = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(meta.collegeLogoData || '')
    ? meta.collegeLogoData || ''
    : '';
  const brandHeader = [
    '<header class="brand-header">',
    logoData ? '<img class="college-logo" src="' + escapeHtml(logoData) + '" alt="College logo" />' : '',
    '<div class="brand-copy">',
    '<h1>' + escapeHtml(meta.collegeName || 'College ERP') + '</h1>',
    meta.collegeSubtitle ? '<div class="college-subtitle">' + escapeHtml(meta.collegeSubtitle) + '</div>' : '',
    '<div class="report-title">' + escapeHtml(title) + '</div>',
    '</div></header>',
  ].join('');

  return [
    '<!doctype html><html><head><meta charset="utf-8" />',
    '<title>' + escapeHtml(title) + '</title>',
    '<style>',
    '*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#0f172a;margin:18px}',
    '.brand-header{display:flex;align-items:center;justify-content:center;gap:14px;margin:0 0 8px;text-align:left;break-inside:avoid}',
    '.college-logo{display:block;width:64px;height:64px;object-fit:contain;flex:0 0 64px}',
    '.brand-copy{min-width:0;text-align:center}',
    '.brand-copy h1{font-size:18px;margin:0 0 3px}',
    '.college-subtitle{font-size:10px;color:#475569;margin-bottom:4px}',
    '.report-title{font-size:13px;font-weight:700}',
    '.report-meta{text-align:center;color:#475569;margin-bottom:8px;font-size:10px}',
    '.filter-summary{color:#475569;font-size:9px;margin:0 0 16px;text-align:center}',
    '.matrix-section{margin:0 0 18px;break-inside:auto}',
    '.matrix-section+.matrix-section{break-before:page;page-break-before:always}',
    '.matrix-section h2{font-size:13px;margin:0 0 3px;color:#172554}',
    '.section-meta{color:#475569;font-size:10px;margin-bottom:8px}',
    'table{width:100%;border-collapse:collapse;table-layout:auto}',
    'th,td{border:1px solid #64748b;padding:4px;text-align:center;vertical-align:middle;overflow-wrap:anywhere}',
    'th{background:#f1f5f9;font-size:8px}td{font-size:8px}',
    'th.category{background:#dbeafe;font-weight:700}',
    'td:nth-child(2),th:nth-child(2){text-align:left;min-width:120px}',
    'thead{display:table-header-group}tfoot th{background:#e2e8f0;font-weight:700}',
    'tr{break-inside:avoid;page-break-inside:avoid}',
    '.matrix-note{margin:6px 0 0;color:#64748b;font-size:8px}',
    '@media print{@page{size:landscape;margin:8mm}body{margin:0}}',
    '</style></head><body>',
    brandHeader,
    '<div class="report-meta">Generated on ' + escapeHtml(new Date().toLocaleString()) +
      ' · ' + sections.length + ' subject/class-section report(s)</div>',
    filters,
    sectionHtml || '<p>No assignment records match the selected filters.</p>',
    '<script>window.onload = () => window.print();</script>',
    '</body></html>'
  ].join('');
}
