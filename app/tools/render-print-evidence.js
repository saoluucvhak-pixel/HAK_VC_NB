// Dựng toàn bộ mẫu in với dữ liệu kiểm thử (ít dòng / nhiều dòng / tên dài) -> HTML+PDF trong thư mục đích. Dùng: node tools/render-print-evidence.js <thư mục>; sau đó pdftoppm -r 75 -png để xem từng trang.
const path=require('path'),fs=require('fs');
const APP=require('path').resolve(__dirname,'..');
const { install, KETOAN, rid } = require(APP+'/tests/install');
const { ReportService } = require(APP+'/main/reports/ReportService');
const { chromiumPdfRenderer } = require(APP+'/main/reports/pdf');
const html = require(APP+'/main/reports/htmlTemplates');
const OUT=process.argv[2]||'/tmp/prout'; fs.mkdirSync(OUT,{recursive:true});
(async()=>{
  const {store,periods,contractId}=await install('HAKQN');
  const k=await periods.calculate({contractId,dateFrom:'2026-09-18',dateTo:'2026-09-23',routeCode:'VC.007',reportDate:'2026-09-24',clientRequestId:rid(),user:KETOAN});
  const pid=k.period.period_id;
  const render=chromiumPdfRenderer({executablePath:'/opt/pw-browsers/chromium'});
  const R=new ReportService(store,{pdfRenderer:render});
  const out=async(name,page,landscape)=>{fs.writeFileSync(`${OUT}/${name}.html`,page);fs.writeFileSync(`${OUT}/${name}.pdf`,await render(page,{landscape}));};
  const P={periodId:pid}; const range={dateFrom:'2026-01-01',dateTo:'2026-12-31'};
  // draft state (kỳ nháp) + confirmed state
  await out('bkvc-nhap',R.html({report:'BKVC',params:P}),false);
  await periods.confirm({periodId:pid,rowVersion:store.get('KY_TINH',pid).row_version,user:KETOAN});
  const defs={BKVC:[P,false],PRICING_SHEET:[P,false],FUEL_HANDOVER:[P,false],RECONCILIATION_STATEMENT:[P,false],CONTRACT_BASIS:[{contractId,asOf:'2026-09-24'},true],
    BKCT:[P,true],PRICING:[P,true],INVOICE:[P,true],TICKETS:[range,true],FUEL_LIST:[range,true],VOLUME:[range,true],VEHICLE_LOG:[{...range,plateNo:'43H-01021'},true]};
  for(const [rep,[p,l]] of Object.entries(defs)){ try{ await out(rep.toLowerCase()+'-thuc',R.html({report:rep,params:p}),l);}catch(e){console.log('ERR',rep,e.message);} }
  // heavy synthetic
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const bk=R.bkvc(P);
  const long='CÔNG TY TRÁCH NHIỆM HỮU HẠN MỘT THÀNH VIÊN VẬN TẢI VÀ THƯƠNG MẠI DỊCH VỤ TỔNG HỢP HẢI ĐẢO XANH QUẢNG NGÃI CHI NHÁNH MIỀN TRUNG';
  const mk=(n)=>{const d=JSON.parse(JSON.stringify(bk)); const base=d.lines[0]; d.lines=rep(n,(i)=>({...base,seq:i+1,plate_no:`43H-${String(10000+i).slice(1)}`,note:i%7===0?'Ghi chú khá dài để kiểm tra việc xuống dòng trong ô ghi chú của bảng':''}));
    d.totals={...d.totals,trips:d.lines.reduce((a,l)=>a+l.trip_count,0),kg:d.lines.reduce((a,l)=>a+l.kg,0),ton:d.lines.reduce((a,l)=>a+l.ton,0),amount:d.lines.reduce((a,l)=>a+l.amount,0),vat:d.lines.reduce((a,l)=>a+l.vat,0),total:d.lines.reduce((a,l)=>a+l.amount_incl_vat,0)}; return d;};
  await out('bkvc-120',html.bkvc(mk(120)),false);
  await out('bkvc-3',html.bkvc(mk(3)),false);
  const lg=mk(30); lg.header.carrier.unitName=long; lg.signers.carrier.unitName=long; lg.signers.customer.unitName=long; lg.signers.customer.signer.name='Nguyễn Thị Thanh Thảo Nguyên Phương Ánh Tuyết'; lg.signers.customer.signer.title='Phó Tổng Giám đốc phụ trách khối vận tải';
  await out('bkvc-tendai',html.bkvc(lg),false);
  const rc=R.reconciliationStatement(P);
  const mr=(n)=>{const d=JSON.parse(JSON.stringify(rc)); const b=d.byPlate[0]; d.byPlate=rep(n,(i)=>({...b,plateNo:`43H-${String(10000+i).slice(1)}`})); return d;};
  await out('reconcile-90',html.reconciliationStatement(mr(90)),false);
  const lr=mr(5); lr.carrier.unitName=long; lr.customer.unitName=long; lr.signers.carrier.unitName=long; lr.signers.customer.unitName=long; lr.signers.customer.signer.name='Nguyễn Thị Thanh Thảo Nguyên Phương Ánh Tuyết'; await out('reconcile-tendai',html.reconciliationStatement(lr),false);
  const fh=R.fuelHandover(P);
  const mf=(n)=>{const d=JSON.parse(JSON.stringify(fh)); d.docs.forEach((doc)=>{const r=doc.rows[0]; doc.rows=rep(n,(i)=>({...r,seq:i+1})); const b=doc.byPlate[0]; doc.byPlate=rep(Math.max(3,n/3|0),(i)=>({...b,seq:i+1,plateNo:`43H-${String(10000+i).slice(1)}`}));}); return d;};
  await out('fuel-80',html.fuelHandover(mf(80)),false);
  const ps=R.pricingSheet(P); await out('pricing-sheet-long',html.pricingSheet((()=>{const q=JSON.parse(JSON.stringify(ps));q.customer.unitName=long;q.signers.customer.unitName=long;q.signers.carrier.unitName=long;q.signers.customer.signer.name='Nguyễn Thị Thanh Thảo Nguyên Phương Ánh Tuyết';return q;})()),false);
  const cb=R.contractBasis({contractId,asOf:'2026-09-24'});
  const mc=(n)=>{const d=JSON.parse(JSON.stringify(cb)); const r=d.rows[0]; d.rows=rep(n,(i)=>({...r,stt:i+1,routeCode:`VC.${String(i+1).padStart(3,'0')}`,routeName:i%5===0?'Tuyến rất dài từ Nhà máy chế biến gỗ dăm Dung Quất đến Cảng xuất khẩu Quy Nhơn qua Quốc lộ 1A':r.routeName})); return d;};
  await out('contract-basis-40',html.contractBasis(mc(40)),true);
  // table reports heavy
  const tb=(rep0,n,p)=>{const d=R[{BKCT:'bkct',TICKETS:'ticketList',FUEL_LIST:'fuelList',VOLUME:'volumeSummary',VEHICLE_LOG:'vehicleLog',PRICING:'pricing',INVOICE:'invoice'}[rep0]](p); return d;};
  const t=tb('TICKETS',0,range); const td=JSON.parse(JSON.stringify(t)); const r0=td.rows[0]; td.rows=rep(150,(i)=>({...r0,ticket_no:`T${String(i).padStart(5,'0')}`})); await out('tickets-150',html.table(td,{landscape:true}),true);
  const bc=R.bkct(P); const bd=JSON.parse(JSON.stringify(bc)); const b0=bd.rows[0]; bd.rows=rep(120,(i)=>({...b0})); await out('bkct-120',html.table(bd,{landscape:true}),true);
  console.log(Object.keys(bk), Object.keys(rc), Object.keys(t));
  await render.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
