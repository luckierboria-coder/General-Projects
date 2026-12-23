import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import JSZip from 'jszip';
import Presentation from 'pptxgenjs';
import { z } from 'zod';
import { writeFileSync } from 'node:fs';

const xml = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const text = z.string().max(2000).refine(s=>!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s));
const coord = z.number().finite().min(-1e7).max(1e7);

async function spreadsheet(rows) {
  const zip = new JSZip();
  const ns='http://schemas.openxmlformats.org/';
  const main=ns+'spreadsheetml/2006/main', rel=ns+'officeDocument/2006/relationships';
  function link(file,type,target) {
    zip.file(file,`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`);
  }
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  zip.file('[Content_Types].xml',`<Types xmlns="${ns}package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/></Types>`);
  link('_rels/.rels','officeDocument','xl/workbook.xml');
  link('xl/_rels/workbook.xml.rels','worksheet','worksheets/sheet1.xml');
  zip.file('xl/workbook.xml',`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="数据" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  const body=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>{
    const r=String.fromCharCode(65+j)+(i+1);
    return typeof value==='number' ? `<c r="${r}"><v>${value}</v></c>` :
      `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  }).join('')+'</row>').join('');
  zip.file('xl/worksheets/sheet1.xml',`<worksheet xmlns="${main}"><sheetData>${body}</sheetData></worksheet>`);
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}

export function registerExports(tool,resolve,file) {
  function output(ext,description,fields,generate) {
    tool('create_'+ext,description,{path:file,...fields},async args=>{
      if (!args.path.toLowerCase().endsWith('.'+ext)) throw Error();
      const bytes=await generate(args);
      writeFileSync(resolve(args.path,true),bytes,{flag:'wx',mode:0o600});
      return {created:args.path};
    });
  }
  output('docx','创建 Word 文档，不覆盖',{title:text,paragraphs:z.array(text).max(100)},a=>
    Packer.toBuffer(new Document({sections:[{children:[
      new Paragraph({text:a.title,heading:HeadingLevel.TITLE}),...a.paragraphs.map(s=>new Paragraph(s))
    ]}]})));
  output('xlsx','创建 Excel 单表，最多 26 列，字符串不解析为公式',
    {rows:z.array(z.array(z.union([text,z.number()])).min(1).max(26)).min(1).max(500)},a=>spreadsheet(a.rows));
  output('pptx','创建 PowerPoint 演示文稿，每页标题及正文',
    {slides:z.array(z.object({title:z.string().max(90),body:z.string().max(550)})).min(1).max(40)},async a=>{
      const ppt=new Presentation();
      ppt.layout='LAYOUT_WIDE';
      for(const [i,s] of a.slides.entries()){
        const slide=ppt.addSlide();
        slide.background={color:'F6F9FC'};
        slide.addText('UAMB     /     '+String(i+1).padStart(2,'0'),{x:0.8,y:0.5,w:4,h:0.4,color:'16726B',bold:true,fontSize:13});
        slide.addText(s.title,{x:0.8,y:1.1,w:11.7,h:1.4,color:'142C47',bold:true,fontSize:32,fit:'shrink'});
        slide.addText(s.body,{x:0.8,y:2.7,w:11.7,h:4.1,fontSize:20,color:'284160',valign:'top',fit:'shrink'});
      }
      return ppt.write({outputType:'nodebuffer'});
    });
  output('dxf','创建二维 DXF 线段图，按 x1 y1 x2 y2 输入',
    {lines:z.array(z.array(coord).length(4)).min(1).max(500)},a=>{
      const lines=a.lines.flatMap(([x,y,u,v])=>[0,'LINE',8,0,10,x,20,y,30,0,11,u,21,v,31,0]);
      return [0,'SECTION',2,'ENTITIES',...lines,0,'ENDSEC',0,'EOF',''].join('\n');
    });
  output('stl','创建 ASCII STL 三角网格，输入各三角形的三个三维顶点',
    {triangles:z.array(z.array(z.array(coord).length(3)).length(3)).min(1).max(200)},a=>{
      const facets=a.triangles.map(([p,q,r])=>{
        const [x,y,z]=q.map((v,i)=>v-p[i]),[u,v,w]=r.map((v,i)=>v-p[i]);
        const normal=[y*w-z*v,z*u-x*w,x*v-y*u],len=Math.hypot(...normal);
        if(!len) throw Error();
        return ['facet normal '+normal.map(n=>n/len).join(' '),'outer loop',
          ...[p,q,r].map(t=>'vertex '+t.join(' ')),'endloop','endfacet'].join('\n');
      });
      return ['solid uamb',...facets,'endsolid uamb',''].join('\n');
    });
}
