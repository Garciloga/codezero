import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import PDFDocument from "pdfkit";
import * as fontkit from "fontkit";

const width = 515;
const left = 40;
const bodyStart = 108;
const bodyEnd = 788;
const segmenter = new Intl.Segmenter("und",{granularity:"grapheme"});
const fonts = new Map();

function loadFont(name) {
  if (!fonts.has(name)) {
    const file = readFileSync(join(process.cwd(),"assets","attendance-fonts",name));
    const bytes = name.endsWith(".br") ? brotliDecompressSync(file) : file;
    fonts.set(name,{bytes,font:fontkit.create(bytes)});
  }
  return fonts.get(name);
}

function supported(font, text) {
  return Array.from(text).every(character => font.hasGlyphForCodePoint(character.codePointAt(0)));
}

export async function renderAttendancePdf(lines, title, count, companyLogo) {
  const latinName = "NotoSans-Regular.ttf";
  const cjkName = "AttendanceCJK.otf.br";
  const latin = loadFont(latinName);
  const pdf = new PDFDocument({size:"A4",margin:0,autoFirstPage:false,compress:true,
    font:latin.bytes,info:{Title:title,Author:"Garciloga"}});
  const chunks = [];
  pdf.on("data",chunk=>chunks.push(chunk));
  const result = new Promise((resolve,reject)=>{
    pdf.once("end",()=>resolve(Buffer.concat(chunks)));
    pdf.once("error",reject);
  });
  let cjk;
  function runs(text) {
    const groups = [];
    for (const {segment} of segmenter.segment(text.normalize("NFC"))) {
      let name = latinName;
      if (!supported(latin.font,segment)) {
        if (!cjk) {
          cjk=loadFont(cjkName);
          pdf.registerFont(cjkName,cjk.bytes);
        }
        if (!supported(cjk.font,segment)) throw Error("EXPORT_PDF_UNSUPPORTED_TEXT");
        name=cjkName;
      }
      const previous=groups.at(-1);
      if (previous?.name===name) previous.text+=segment;
      else groups.push({name,text:segment});
    }
    return groups;
  }
  pdf.registerFont(latinName,latin.bytes);

  function draw(text,x,y,size,color) {
    for (const run of runs(text)) {
      pdf.font(run.name).fontSize(size).fillColor(color);
      pdf.text(run.text,x,y,{lineBreak:false});
      x+=pdf.widthOfString(run.text);
    }
  }
  function wrap(text,size,maxWidth=width-12) {
    const pieces=[];
    for (const run of runs(text)) {
      pdf.font(run.name).fontSize(size);
      for (const {segment} of segmenter.segment(run.text))
        pieces.push({segment,width:pdf.widthOfString(segment)});
    }
    const wrapped=[];
    let line="",used=0;
    for (const piece of pieces) {
      if (used+piece.width>maxWidth && line) {
        wrapped.push(line);
        line="";
        used=0;
      }
      line+=piece.segment;
      used+=piece.width;
    }
    wrapped.push(line);
    return wrapped;
  }

  try {
    const logo=companyLogo ? pdf.openImage(companyLogo) : null;
    const titleLines=wrap(title,13,logo ? width-112 : width-12);
    if (titleLines.length>2) throw Error("EXPORT_PDF_PAGE_LIMIT");
    const pageLines=[];
    for (const line of lines) {
      for (const text of wrap(line.text,9)) pageLines.push({text,kind:line.kind});
      if (pageLines.length>40000) throw Error("EXPORT_PDF_PAGE_LIMIT");
    }
    const linesPerPage=Math.floor((bodyEnd-bodyStart)/14);
    const pageCount=Math.ceil(pageLines.length/linesPerPage);
    for (let page=0;page<pageCount;page++) {
      pdf.addPage();
      pdf.rect(0,0,595,88).fill("#064E3B");
      if (logo) {
        pdf.roundedRect(470,18,85,52,5).fill("#FFFFFF");
        pdf.image(logo,475,23,{fit:[75,42],align:"center",valign:"center"});
      }
      titleLines.forEach((text,index)=>draw(text,left,24+17*index,13,"#FFFFFF"));
      draw("Página " + (page+1) + " / " + pageCount + "  |  Registros: " + count,left,65,9,"#D1FAE5");
      const start=page*linesPerPage;
      for (const [index,line] of pageLines.slice(start,start+linesPerPage).entries()) {
        const y=bodyStart+14*index;
        if (line.kind==="record") pdf.rect(left-5,y-1,width+10,13).fill("#E6F5EE");
        draw(line.text,left,y,9,line.kind==="record" ? "#064E3B" : "#182724");
      }
    }
    pdf.end();
    return await result;
  } catch (error) {
    pdf.destroy();
    throw error;
  }
}
