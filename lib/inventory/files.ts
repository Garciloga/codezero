export async function readInventoryFile(file: File) {
  if (file.size > 5_000_000) throw Error();
  let matrix: string[][] = [];
  if (/\.xlsx$/i.test(file.name)) {
    const { Workbook } = await import("exceljs");
    const book = new Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const sheet = book.worksheets[0];
    if (sheet.rowCount > 501 || sheet.columnCount > 80) throw Error();
    sheet.eachRow((row) =>
      matrix.push(
        Array.from({ length: sheet.columnCount }, (_, i) =>
          row.getCell(i + 1).text.trim(),
        ),
      ),
    );
  } else {
    const csv = await import("papaparse");
    const parsed = csv.parse<string[]>(await file.text(), {
      skipEmptyLines: "greedy",
      preview: 502,
    });
    if (parsed.errors.length) throw Error();
    matrix = parsed.data.map((row) => row.map((cell) => cell.trim()));
  }
  if (
    matrix.length < 2 ||
    matrix.length > 501 ||
    matrix.some((row) => row.length > 80)
  )
    throw Error();
  return matrix;
}
export async function saveInventoryFile(
  name: string,
  format: string,
  headers: string[],
  rows: string[][],
) {
  let blob: Blob;
  if (format === "pdf") {
    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const pdf = new jsPDF({ orientation: "landscape", format: "a3" });
    pdf.text(name, 12, 12);
    autoTable(pdf, {
      head: [headers],
      body: rows,
      startY: 18,
      styles: { fontSize: 7, overflow: "linebreak" },
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: 0,
    });
    blob = pdf.output("blob");
  } else if (format === "xlsx") {
    const { Workbook } = await import("exceljs");
    const book = new Workbook(),
      sheet = book.addWorksheet("Inventory");
    sheet.addRows([headers, ...rows]);
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((c) => (c.width = 24));
    blob = new Blob([await book.xlsx.writeBuffer()]);
  } else {
    const csv = await import("papaparse");
    blob = new Blob(
      [
        "\ufeff",
        csv.unparse([headers, ...rows], {
          escapeFormulae: /^[\s]*[=+@-]|^[\t\r]/,
        }),
      ],
      { type: "text/csv;charset=utf-8" },
    );
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
