function makeSeed(){
let s=7;const rnd=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646};
const clients=[
{id:'c1',type:'subcontracting',name:'Baltic Steelworks UAB',code:'305112233',vat:'LT100012345617',address:'Pramonės pr. 16, Kaunas',contact:'Rimantas Jonaitis',email:'r.jonaitis@balticsteel.example',phone:'+370 600 11223'},
{id:'c2',type:'recruitment',name:'Nordic Shipyard UAB',code:'302998877',vat:'LT100098765412',address:'Minijos g. 180, Klaipėda',contact:'Ingrida Petrauskienė',email:'i.petrauskiene@nordicship.example',phone:'+370 600 44556'},
{id:'c3',type:'recruitment',name:'Vilnius Agro Foods UAB',code:'304556677',vat:'LT100055566713',address:'Ukmergės g. 280, Vilnius',contact:'Darius Kazlauskas',email:'d.kazlauskas@agrofoods.example',phone:'+370 600 77889'},
{id:'c4',type:'subcontracting',name:'Amber Energy Construct UAB',code:'306667788',vat:'LT100066677719',address:'Tilžės g. 140, Šiauliai',contact:'Agnė Vaitkutė',email:'a.vaitkute@amberenergy.example',phone:'+370 600 99001'}];
const projects=[
{id:'p1',contractValue:100000,targetMargin:25,bWages:55000,bCars:5000,bHousing:4500,bFlights:1500,bOther:1000,name:'Steel frame welding',clientId:'c1',site:'Kaunas FEZ, Hall B',rate:24.5,otRate:30,start:'2026-09-01',end:'2027-03-31',status:'active',type:'recruitment'},
{id:'p2',contractValue:120000,targetMargin:22,bWages:85000,bCars:12000,bHousing:9000,bFlights:5000,bOther:1500,name:'Hull block assembly',clientId:'c2',site:'Klaipėda, Dock 3',rate:27,otRate:34,start:'2026-08-15',end:'2027-06-30',status:'active'},
{id:'p3',contractValue:28000,targetMargin:20,bWages:26000,bCars:2000,bHousing:3500,bFlights:1000,bOther:500,name:'Packing line staffing',clientId:'c3',site:'Vilnius, Ukmergės g. 280',rate:18.5,otRate:23,start:'2026-10-01',end:'2027-01-31',status:'active'},
{id:'p4',defectsMonths:12,reqs:['induction','doc:Electrical safety qualification (ESA)'],retDue1:'2027-03-15',retDue2:'2028-03-15',contractValue:75000,targetMargin:20,bWages:42000,bCars:4500,bHousing:3000,bFlights:1200,bOther:12000,sections:[{id:'sc1',name:'Level 1 smoke dampers',value:30000,budget:20000,hours:640,phase:'Level 1 smoke dampers'},{id:'sc2',name:'Level 1 fire alarm loop',value:18000,budget:12000,hours:380,phase:'Level 1 fire alarm loop'},{id:'sc3',name:'Level 2 smoke dampers',value:22000,budget:14500,hours:470,phase:'Level 2 smoke dampers'},{id:'sc4',name:'Testing, commissioning and documentation',value:5000,budget:3000,hours:80,phase:'',done:40}],name:'Fire and smoke control electrics',stages:['Containment','Cabling','Termination','Testing'],clientId:'c4',site:'Kuršėnai, Šiauliai district',rate:22,otRate:27.5,start:'2026-09-15',end:'2027-02-28',status:'active'},
{id:'p5',contractValue:60000,targetMargin:22,bWages:40000,bCars:3000,bHousing:3000,bFlights:2000,bOther:1000,name:'Warehouse fit-out',clientId:'c1',site:'Kaunas, Veiverių g. 150',rate:21,otRate:26,start:'2027-01-11',end:'2027-04-30',status:'planned',type:'recruitment'}];
const W=[
['w1','Tomas','Petrauskas','Welder','Lithuania','p1',14.5],
['w2','Oleksandr','Kovalenko','Welder','Ukraine','p1',14],
['w3','Rajesh','Kumar','Pipe fitter','India','p2',15],
['w4','Mark','Dela Cruz','Shipfitter','Philippines','p2',15],
['w5','Andrius','Navickas','Forklift operator','Lithuania','p3',11.5],
['w6','Dilnoza','Karimova','Packer','Uzbekistan','p3',10.5],
['w7','Ivan','Melnyk','Electrician','Ukraine','p4',14],
['w8','Sanjay','Patel','Solar installer','India','p4',12.5],
['w9','Joel','Santos','Shipfitter','Philippines','p2',15],
['w10','Greta','Mikalajūnaitė','Quality controller','Lithuania','p3',12],
['w11','Bohdan','Shevchenko','Electrician','Ukraine','p4',14],
['w12','Aziz','Rakhimov','Welder','Uzbekistan','p1',13.5]];
const workers=W.map(([id,first,last,position,nat,projectId,wage],i)=>({id,first,last,position,nat,projectId,wage,status:'active',start:['2026-09-01','2026-09-08','2026-08-17','2026-08-17','2026-10-01','2026-10-05','2026-09-15','2026-09-21','2026-09-01','2026-10-01','2026-09-15','2026-09-08'][i],phone:'+370 6'+String(10000000+i*7351).slice(1),email:(first+'.'+last).toLowerCase().replace(/[^a-z.]/g,'')+'@mail.example'}));
workers.forEach(w=>{w.payType='hourly';if(w.id==='w10'){w.payType='monthly';w.salary=2100}if(w.id==='w8'){w.payType='daily';w.dayRate=105}});
workers.forEach(w=>{w.taxProfile=['w3','w7','w11'].includes(w.id)?'sub':['w2','w9'].includes(w.id)?'fin':'a1';if(w.taxProfile==='fin')w.finTaxRate=25});
workers.forEach((w,i)=>{if(w.taxProfile==='sub'){w.ivNo='IV-'+String(1048200+i*317);if(w.id==='w7'){w.vatMode='rc';w.vatNo='PL'+String(5260310000+i*71)}else w.vatMode='';w.bic=['HABALT22','CBVILT2X','AGBLLT2X','REVOLT21'][i%4]}});
Object.assign(workers[1],{fiTaxNo:'100234567891',valttiNo:'0451 2290 7713',valttiExpiry:'2027-01-08'});Object.assign(workers[8],{fiTaxNo:'100987654320',valttiNo:'0451 3318 0942',valttiExpiry:'2027-09-30'});
Object.assign(workers[0],{a1No:'LT-A1-2026-118204',a1Expiry:'2027-01-05'});Object.assign(workers[6],{clear:{p4:{ind:'2026-09-15',indBy:'Laura Stankevičienė'}}});Object.assign(workers[7],{clear:{p4:{ind:'2026-09-21',indBy:'Laura Stankevičienė'}}});Object.assign(workers[3],{a1No:'LT-A1-2026-097731',a1Expiry:'2027-06-30'});
const cars=[
{id:'car1',plate:'LKM 482',model:'VW Transporter T6.1',year:2022,workerId:'w1',insurance:'2027-03-14',inspection:'2027-08-01',mileage:84210,monthly:690},
{id:'car2',plate:'JHT 117',model:'Ford Transit Custom',year:2021,workerId:'w3',insurance:'2026-12-28',inspection:'2027-05-19',mileage:112400,monthly:640},
{id:'car3',plate:'MBS 905',model:'Toyota Proace',year:2023,workerId:'w7',insurance:'2027-06-30',inspection:'2026-12-20',mileage:51300,monthly:720},
{id:'car4',plate:'KRA 336',model:'Škoda Octavia Combi',year:2020,workerId:'w5',insurance:'2027-02-02',inspection:'2027-02-02',mileage:168900,monthly:410},
{id:'car5',plate:'NFE 721',model:'Renault Trafic',year:2022,workerId:'w9',insurance:'2027-04-11',inspection:'2027-09-30',mileage:77800,monthly:650},
{id:'car6',plate:'GDA 058',model:'Dacia Dokker',year:2019,workerId:'',insurance:'2027-01-09',inspection:'2026-11-30',mileage:201450,monthly:290}];
const houses=[
{id:'hs1',name:'Kaunas apartment',address:'Savanorių pr. 120-4, Kaunas',beds:4,rent:900,landlord:'Kauno Nuoma UAB'},
{id:'hs2',name:'Klaipėda house',address:'Taikos pr. 45-12, Klaipėda',beds:6,rent:1150,landlord:'J. Rimkus (private)'},
{id:'hs3',name:'Vilnius apartment',address:'Ukmergės g. 210-8, Vilnius',beds:3,rent:850,landlord:'Sostinės Būstas UAB'},
{id:'hs4',name:'Šiauliai apartment',address:'Tilžės g. 60-3, Šiauliai',beds:4,rent:700,landlord:'V. Paulauskienė (private)'}];
const stays=[
{id:'st1',workerId:'w2',houseId:'hs1',checkIn:'2026-09-07',checkOut:'',deduction:150},
{id:'st2',workerId:'w12',houseId:'hs1',checkIn:'2026-09-07',checkOut:'',deduction:150},
{id:'st3',workerId:'w3',houseId:'hs2',checkIn:'2026-08-16',checkOut:'',deduction:150},
{id:'st4',workerId:'w4',houseId:'hs2',checkIn:'2026-08-16',checkOut:'2026-12-19',deduction:150},
{id:'st5',workerId:'w9',houseId:'hs2',checkIn:'2026-08-31',checkOut:'',deduction:150},
{id:'st6',workerId:'w6',houseId:'hs3',checkIn:'2026-10-04',checkOut:'',deduction:120},
{id:'st7',workerId:'w7',houseId:'hs4',checkIn:'2026-09-14',checkOut:'',deduction:120},
{id:'st8',workerId:'w8',houseId:'hs4',checkIn:'2026-09-20',checkOut:'',deduction:120},
{id:'st9',workerId:'w11',houseId:'hs4',checkIn:'2026-09-14',checkOut:'',deduction:120},
{id:'st10',workerId:'w8',houseId:'hs1',checkIn:'2026-09-14',checkOut:'2026-09-20',deduction:0},
{id:'st11',workerId:'w4',houseId:'hs2',checkIn:'2027-01-05',checkOut:'',deduction:150}];
const flights=[
{id:'f1',workerId:'w3',from:'DEL Delhi',to:'VNO Vilnius',date:'2026-08-15',airline:'Turkish Airlines',ref:'TK7QX2',cost:612,billTo:'company',paid:true},
{id:'f2',workerId:'w4',from:'MNL Manila',to:'VNO Vilnius',date:'2026-08-15',airline:'Qatar Airways',ref:'QR4LM9',cost:845,billTo:'client',paid:true},
{id:'f3',workerId:'w9',from:'MNL Manila',to:'VNO Vilnius',date:'2026-08-30',airline:'Qatar Airways',ref:'QR8PZ1',cost:798,billTo:'client',paid:true},
{id:'f4',workerId:'w6',from:'TAS Tashkent',to:'RIX Riga',date:'2026-10-03',airline:'Uzbekistan Airways',ref:'HY2KD7',cost:389,billTo:'company',paid:true},
{id:'f5',workerId:'w12',from:'TAS Tashkent',to:'RIX Riga',date:'2026-09-06',airline:'Uzbekistan Airways',ref:'HY9RT3',cost:402,billTo:'company',paid:true},
{id:'f6',workerId:'w8',from:'BOM Mumbai',to:'VNO Vilnius',date:'2026-09-13',airline:'LOT Polish Airlines',ref:'LO5WB8',cost:574,billTo:'company',paid:true},
{id:'f7',workerId:'w4',from:'VNO Vilnius',to:'MNL Manila',date:'2026-12-19',airline:'Qatar Airways',ref:'QR6GH4',cost:910,billTo:'client',paid:false},
{id:'f8',workerId:'w4',from:'MNL Manila',to:'VNO Vilnius',date:'2027-01-04',airline:'Qatar Airways',ref:'QR6GH4',cost:0,billTo:'client',paid:false},
{id:'f9',workerId:'w3',from:'VNO Vilnius',to:'DEL Delhi',date:'2026-12-22',airline:'Turkish Airlines',ref:'TK3NV5',cost:688,billTo:'company',paid:false},
{id:'f10',workerId:'w3',from:'DEL Delhi',to:'VNO Vilnius',date:'2027-01-08',airline:'Turkish Airlines',ref:'TK3NV5',cost:0,billTo:'company',paid:false}];
const mkTicket=(f,w)=>{const x=s=>String(s).replace(/[<>&"]/g,'');const svg=`<svg xmlns='http://www.w3.org/2000/svg' width='800' height='420' viewBox='0 0 800 420' font-family='Arial,sans-serif'><rect width='800' height='420' rx='18' fill='#fff' stroke='#d6d3cc' stroke-width='2'/><rect width='800' height='70' rx='18' fill='#11131a'/><rect y='52' width='800' height='18' fill='#11131a'/><text x='32' y='45' fill='#fff' font-size='24' font-weight='700'>E-TICKET · ITINERARY RECEIPT</text><text x='768' y='45' fill='#ff5a1f' font-size='20' font-weight='700' text-anchor='end'>${x(f.ref)}</text><text x='32' y='115' fill='#6a6f7c' font-size='15'>PASSENGER</text><text x='32' y='142' fill='#11131a' font-size='24' font-weight='700'>${x((w.last+' / '+w.first).toUpperCase())}</text><text x='32' y='200' fill='#6a6f7c' font-size='15'>FROM</text><text x='32' y='236' fill='#11131a' font-size='34' font-weight='700'>${x(f.from)}</text><text x='430' y='200' fill='#6a6f7c' font-size='15'>TO</text><text x='430' y='236' fill='#11131a' font-size='34' font-weight='700'>${x(f.to)}</text><text x='32' y='300' fill='#6a6f7c' font-size='15'>DATE</text><text x='32' y='328' fill='#11131a' font-size='22' font-weight='700'>${x(f.date)}</text><text x='260' y='300' fill='#6a6f7c' font-size='15'>CARRIER</text><text x='260' y='328' fill='#11131a' font-size='22' font-weight='700'>${x(f.airline)}</text><text x='560' y='300' fill='#6a6f7c' font-size='15'>BAGGAGE</text><text x='560' y='328' fill='#11131a' font-size='22' font-weight='700'>1 x 23 kg</text><text x='32' y='392' fill='#6a6f7c' font-size='13'>Sample ticket for the GTG beta. Check in online 24 h before departure and bring your passport.</text></svg>`;return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)};

const docs=[
['w1','Driving licence B','Driving licence','2031-05-12','approved'],
['w2','Passport','ID document','2029-02-18','approved'],
['w2','Temporary residence permit','Residence permit','2026-12-30','approved'],
['w2','Welding certificate EN ISO 9606-1','Certificate','2027-04-02','approved'],
['w3','Passport','ID document','2030-07-01','approved'],
['w3','National D visa (work)','Visa / work permit','2027-02-14','approved'],
['w4','Passport','ID document','2028-11-22','approved'],
['w4','Work permit','Visa / work permit','2026-12-24','pending'],
['w5','Forklift operator licence','Certificate','2026-12-31','approved'],
['w6','Passport','ID document','2031-03-30','approved'],
['w6','Medical certificate','Medical','2026-12-02','approved'],
['w7','Electrical safety qualification (ESA)','Certificate','2027-09-15','approved'],
['w7','Temporary residence permit','Residence permit','2027-09-14','approved'],
['w8','Passport','ID document','2029-10-10','approved'],
['w8','Working at height training','Certificate','2027-01-20','pending'],
['w9','Passport','ID document','2030-01-25','approved'],
['w10','Medical certificate','Medical','2027-06-01','approved'],
['w11','Electrical safety qualification (ESA)','Certificate','2027-03-03','pending'],
['w12','Passport','ID document','2028-06-06','approved'],
['w12','Welding certificate EN ISO 9606-1','Certificate','2026-11-28','rejected']].map((d,i)=>({id:'d'+(i+1),workerId:d[0],title:d[1],type:d[2],expires:d[3],status:d[4],uploaded:'2026-'+(d[4]==='pending'?'12-0'+(3+i%5):'10-1'+(i%9))}));
const hours=[];const shift={p1:['07:00','15:30'],p2:['07:00','15:30'],p3:['08:00','16:30'],p4:['08:00','16:30']};
const pad=n=>String(n).padStart(2,'0');
[1,2,3,4,7,8,9,10,11].forEach(day=>{workers.forEach(w=>{
 const ot=rnd()<0.22?(rnd()<0.5?1:2):0;const [a,b]=shift[w.projectId];const endH=+b.slice(0,2)+ot;
 let status=day<=4?'approved':'pending';let note='';
 const sub=['w3','w7','w11'].includes(w.id);const fr=sub?0:(rnd()<0.12?0.5:1);hours.push(sub?{id:'h-202612'+pad(day)+'-'+w.id,workerId:w.id,projectId:w.projectId,date:'2026-12-'+pad(day),start:a,end:pad(endH)+b.slice(2),hours:8+ot,ot,status,note}:{id:'h-202612'+pad(day)+'-'+w.id,workerId:w.id,projectId:w.projectId,date:'2026-12-'+pad(day),start:'',end:'',dayFrac:fr,hours:fr*8,ot:0,status,note});
})});

const homes={Lithuania:'',Ukraine:'vul. Shevchenka 14, kv. 7, Lviv, Ukraine',India:'12 MG Road, Pune 411001, India',Philippines:'45 Rizal St., Cebu City 6000, Philippines',Uzbekistan:'Amir Temur ko\'chasi 88, Tashkent, Uzbekistan'};
const permit={Lithuania:'EU / EEA citizen',Ukraine:'Temporary residence permit (TRP)',India:'National D visa',Philippines:'Work permit',Uzbekistan:'Temporary residence permit (TRP)'};
workers.forEach((w,i)=>{const st=stays.find(x=>x.workerId===w.id&&!x.checkOut);const h=st?houses.find(x=>x.id===st.houseId):null;const lt=w.nat==='Lithuania';
 Object.assign(w,{kind:['w3','w7','w11'].includes(w.id)?'subcontractor':'employee',dob:(1978+i*2)+'-0'+(1+i%9)+'-1'+(i%9),personalCode:lt?'3'+(78+i*2)+'0'+(1+i%9)+'1'+(i%9)+'0'+(100+i*7):'',passportNo:(w.nat.slice(0,2).toUpperCase())+String(4821930+i*13791).slice(0,7),passportExpiry:2027+(i%5)+'-0'+(1+(i*5)%9)+'-15',permitType:permit[w.nat],permitNo:lt?'':'LT'+String(900120+i*311),permitExpiry:lt?'':(w.id==='w2'?'2026-12-30':w.id==='w4'?'2026-12-24':2027+(i%2)+'-0'+(2+i%7)+'-20'),homeAddress:lt?'':homes[w.nat],ltAddress:h?h.address:(['Žalgirio g. 12-5, Kaunas','Laisvės al. 40-2, Kaunas','Kalvarijų g. 98-14, Vilnius'][i%3]),emergencyName:['Rasa Petrauskienė','Olena Kovalenko','Priya Kumar','Ana Dela Cruz','Jūratė Navickienė','Bakhrom Karimov','Iryna Melnyk','Meera Patel','Liza Santos','Paulius Mikalajūnas','Nadia Shevchenko','Malika Rakhimova'][i],emergencyPhone:'+'+(lt?'370 6':'38 0')+String(1234567+i*1111).slice(0,7),contractType:lt?'Employment contract':'Fixed-term contract',iban:'LT'+String(12+i)+' 7300 0101 '+String(2345+i*91).padStart(4,'0')+' '+String(6789+i*37).padStart(4,'0'),bank:['Swedbank','SEB','Luminor','Revolut'][i%4],licence:['B','B, C','B','B','B, forklift','—','B','B','B, C, CE','B','B','—'][i],skills:['MIG/MAG welding','MIG/MAG welding','Pipe fitting, TIG','Ship fitting','Forklift','Packing','Electrical installation','Solar panels, working at height','Ship fitting','Quality control','Electrical installation','TIG welding'][i],sizes:['L / 44','XL / 45','M / 42','M / 41','L / 43','S / 38','L / 44','M / 42','M / 41','S / 38','XL / 45','L / 43'][i]})});
{const ck=b=>{const d=[...b+'0'].map(Number);const f=ws=>ws.reduce((a,x,i)=>a+x*d[i],0)%11;let k=f([1,2,3,4,5,6,7,8,9,1]);if(k===10){k=f([3,4,5,6,7,8,9,1,2,3]);if(k===10)k=0}return b+k};
 const OCC={Welder:'7212',Electrician:'7411','Solar installer':'7411',Shipfitter:'7214',Packer:'9321','Quality controller':'3115','Pipe fitter':'7126','Forklift driver':'8344'};
 workers.forEach(w=>{if(w.personalCode)w.personalCode=ck((w.id==='w10'?'4':'3')+w.personalCode.slice(1,10));if(w.kind==='employee'){w.profCode=OCC[w.position]||'9329';w.resCountry='LT'}if(w.nat==='Lithuania')w.homeAddress=w.ltAddress+', Lithuania'});
 const W3=workers.find(w=>w.id==='w3'),W7=workers.find(w=>w.id==='w7'),W11=workers.find(w=>w.id==='w11'),W10=workers.find(w=>w.id==='w10');
 Object.assign(W3,{selfReg:'iv',resCountry:'LT'});Object.assign(W11,{selfReg:'iv',resCountry:'LT'});Object.assign(W7,{selfReg:'abroad',resCountry:'PL',homeAddress:'ul. Długa 21/4, 80-827 Gdańsk, Poland',foreignTaxNo:'PL-NIP 526-031-04-97'});
 Object.assign(W10,{taxProfile:'lt',npd:'1'});}
Object.assign(clients[0],{contactRole:'Production manager',siteAddress:'Kaunas FEZ, Hall B',approver:'Rimantas Jonaitis',approverEmail:'r.jonaitis@balticsteel.example',billingEmail:'invoices@balticsteel.example',terms:30,contractNo:'GTG-FC-2026/014',contractStart:'2026-08-20',contractEnd:'2027-08-19'});
Object.assign(clients[1],{contactRole:'HR director',siteAddress:'Minijos g. 180, Dock 3',approver:'Tomas Stankus',approverEmail:'t.stankus@nordicship.example',billingEmail:'ap@nordicship.example',terms:45,contractNo:'GTG-FC-2026/009',contractStart:'2026-08-01',contractEnd:'2027-07-31'});
Object.assign(clients[2],{contactRole:'Operations manager',siteAddress:'Ukmergės g. 280, Vilnius',approver:'Darius Kazlauskas',approverEmail:'d.kazlauskas@agrofoods.example',billingEmail:'buhalterija@agrofoods.example',terms:30,contractNo:'GTG-FC-2026/021',contractStart:'2026-09-25',contractEnd:'2027-01-31'});
Object.assign(clients[3],{contactRole:'Site manager',siteAddress:'Kuršėnai solar park',approver:'Agnė Vaitkutė',approverEmail:'a.vaitkute@amberenergy.example',billingEmail:'finance@amberenergy.example',terms:14,contractNo:'GTG-FC-2026/017',contractStart:'2026-09-10',contractEnd:'2027-03-01'});
const templates=[
{id:'tpl-passport',name:'Passport copy',kind:'upload',docType:'ID document',needsExpiry:true,trigger:'onboard',desc:'Photo of the page with your photo and details. All corners visible.',body:''},
{id:'tpl-trp',name:'Residence permit or visa',kind:'upload',docType:'Residence permit',needsExpiry:true,trigger:'onboard',desc:'Both sides of the card, or the visa page.',body:''},
{id:'tpl-vca',name:'VCA safety certificate',kind:'upload',docType:'Certificate',needsExpiry:true,trigger:'',desc:'Your VCA Basic or VOL-VCA certificate. Required on site.',body:''},
{id:'tpl-medical',name:'Medical check certificate',kind:'upload',docType:'Medical',needsExpiry:true,trigger:'',desc:'Valid occupational health check.',body:''},
{id:'tpl-car',name:'Vehicle handover agreement',kind:'sign',docType:'Signed agreement',needsExpiry:false,trigger:'car',desc:'Please read and sign before you drive the car.',body:"VEHICLE HANDOVER AGREEMENT\n\nDate: {date}\nCompany: GTG Global Engineering (\"the Company\")\nEmployee: {worker}, {position}\n\n1. The Company hands over the vehicle {car}, registration plate {plate}, for work use on the project {project}.\n2. The employee confirms the vehicle was received clean, with no new damage, with documents, keys and a fuel card.\n3. The vehicle may only be used for work trips and travel between accommodation and site. Private use needs written permission.\n4. The employee must follow traffic rules. Fines received while the vehicle is in their use are paid by the employee.\n5. Any accident or damage must be reported to HR the same day, with photos.\n6. Damage caused by gross negligence or by driving under the influence may be deducted from salary, as Lithuanian labour law allows.\n7. The vehicle must be returned on request or when employment ends, in the same condition apart from normal wear."},
{id:'tpl-house',name:'Accommodation rules',kind:'sign',docType:'Signed agreement',needsExpiry:false,trigger:'housing',desc:'Please read and sign on check-in.',body:"ACCOMMODATION RULES\n\nDate: {date}\nEmployee: {worker}\nAddress: {address}\n\n1. The accommodation is provided by the Company for the time of the assignment. The monthly deduction from salary is {deduction}.\n2. Keep the rooms clean. Shared areas are cleaned on a weekly rota.\n3. No smoking inside. No guests staying overnight without permission from HR.\n4. Quiet hours are 22:00 to 07:00.\n5. Report any damage or repairs needed to HR straight away.\n6. On check-out the room is inspected. Damage beyond normal wear may be deducted from salary.\n7. Keys must be returned on the check-out date."}];
const requests=[
{id:'rq1',workerId:'w12',templateId:'tpl-vca',name:'VCA safety certificate',kind:'upload',docType:'Certificate',needsExpiry:true,note:'Your old welding certificate expired. Please upload your VCA certificate too.',due:'2026-12-18',status:'open',created:'2026-12-10',body:'',carId:''},
{id:'rq2',workerId:'w2',templateId:'tpl-trp',name:'Residence permit or visa',kind:'upload',docType:'Residence permit',needsExpiry:true,note:'Your TRP expires 30 Dec. Upload the renewed card when you have it.',due:'2026-12-28',status:'open',created:'2026-12-09',body:'',carId:''},
{id:'rq3',workerId:'w8',templateId:'tpl-vca',name:'VCA safety certificate',kind:'upload',docType:'Certificate',needsExpiry:true,note:'',due:'2026-12-14',status:'submitted',submitted:'2026-12-11',created:'2026-12-05',fileName:'vca_sanjay_patel.jpg',expires:'2036-11-30',body:'',carId:''},
{id:'rq4',workerId:'w3',templateId:'tpl-car',name:'Vehicle handover agreement',kind:'sign',docType:'Signed agreement',needsExpiry:false,note:'Please read and sign before you drive the car.',due:'2026-12-15',status:'open',created:'2026-12-08',body:"VEHICLE HANDOVER AGREEMENT\n\nDate: 08 Dec 2026\nCompany: GTG Global Engineering (\"the Company\")\nEmployee: Rajesh Kumar, Pipe fitter\n\n1. The Company hands over the vehicle Ford Transit Custom, registration plate JHT 117, for work use on the project Hull block assembly.\n2. The employee confirms the vehicle was received clean, with no new damage, with documents, keys and a fuel card.\n3. The vehicle may only be used for work trips and travel between accommodation and site. Private use needs written permission.\n4. The employee must follow traffic rules. Fines received while the vehicle is in their use are paid by the employee.\n5. Any accident or damage must be reported to HR the same day, with photos.\n6. Damage caused by gross negligence or by driving under the influence may be deducted from salary, as Lithuanian labour law allows.\n7. The vehicle must be returned on request or when employment ends, in the same condition apart from normal wear.",carId:'car2'},
{id:'rq5',workerId:'w1',templateId:'tpl-car',name:'Vehicle handover agreement',kind:'sign',docType:'Signed agreement',needsExpiry:false,note:'',due:'2026-09-05',status:'signed',signedName:'Tomas Petrauskas',signedAt:'2026-09-01',created:'2026-09-01',body:"VEHICLE HANDOVER AGREEMENT\n\nDate: 01 Sep 2026\nCompany: GTG Global Engineering (\"the Company\")\nEmployee: Tomas Petrauskas, Welder\n\n1. The Company hands over the vehicle VW Transporter T6.1, registration plate LKM 482, for work use on the project Steel frame welding.\n2. The employee confirms the vehicle was received clean, with no new damage, with documents, keys and a fuel card.\n3. The vehicle may only be used for work trips and travel between accommodation and site. Private use needs written permission.\n4. The employee must follow traffic rules. Fines received while the vehicle is in their use are paid by the employee.\n5. Any accident or damage must be reported to HR the same day, with photos.\n6. Damage caused by gross negligence or by driving under the influence may be deducted from salary, as Lithuanian labour law allows.\n7. The vehicle must be returned on request or when employment ends, in the same condition apart from normal wear.",carId:'car1'}];
hours.filter(h=>h.workerId==='w11'&&h.date>='2026-12-07'&&h.date<='2026-12-13').forEach(h=>{h.wnote='Stayed late on Tuesday and Friday to finish the terminations on Level 1.';if(h.date==='2026-12-11')h.dnote='Waited 40 min for the lift key in the morning'});
const nov={};workers.forEach(w=>{nov[w.id]=Math.round(rnd()*12)});
const invoices=[];let n=41;
const mkLines=(cid,factor)=>{const L=[];projects.filter(p=>p.clientId===cid&&p.status==='active').forEach(p=>{workers.filter(w=>w.projectId===p.id).forEach(w=>{L.push({desc:w.first+' '+w.last+' · '+p.name+' · regular hours',qty:factor,price:p.rate});const o=nov[w.id];if(o)L.push({desc:w.first+' '+w.last+' · '+p.name+' · overtime',qty:o,price:p.otRate});})});return L};
let n9=37;clients.forEach(c=>{const L=[];projects.filter(p=>p.clientId===c.id&&p.status==='active'&&p.start<='2026-09-30').forEach(p=>{workers.filter(w=>w.projectId===p.id&&w.start<='2026-09-30').forEach(w=>{const d=Math.max(0,Math.min(30,31-+w.start.slice(8,10)));const q=w.start<='2026-09-01'?168:Math.round(168*d/30);if(q)L.push({desc:w.first+' '+w.last+' · '+p.name+' · regular hours',qty:q,price:p.rate})})});if(L.length){invoices.push({id:'inv'+n9,number:'GTG-2026-00'+n9,clientId:c.id,period:'2026-09',issued:'2026-10-01',due:'2026-10-31',status:'paid',vatRate:21,lines:L})}n9++});
clients.forEach(c=>{invoices.push({id:'inv'+n,number:'GTG-2026-00'+n,clientId:c.id,period:'2026-10',issued:'2026-11-02',due:'2026-11-30',status:c.id==='c3'?'sent':'paid',vatRate:21,lines:mkLines(c.id,176)});n++});
clients.forEach(c=>{const L=mkLines(c.id,160);if(c.id==='c2')L.push({desc:'Flight rebill · Mark Dela Cruz · MNL–VNO (Aug)',qty:1,price:845},{desc:'Flight rebill · Joel Santos · MNL–VNO (Aug)',qty:1,price:798});invoices.push({id:'inv'+n,number:'GTG-2026-00'+n,clientId:c.id,period:'2026-11',issued:'2026-12-01',due:'2026-12-31',status:c.id==='c1'?'paid':'sent',vatRate:21,lines:L});n++});
{const CL=[['Level 1 smoke dampers',30000],['Level 1 fire alarm loop',18000],['Level 2 smoke dampers',22000],['Testing, commissioning and documentation',5000]];const CP={'2026-09':[10,0,0,0],'2026-10':[35,10,0,20],'2026-11':[80,45,15,40]};let cn=0,td=0;
invoices.filter(i=>i.clientId==='c4').sort((a,b)=>a.period<b.period?-1:1).forEach(i=>{const pc=CP[i.period];if(!pc)return;const lines=CL.map((x,k)=>({desc:x[0],value:x[1],pct:pc[k]}));const t=lines.reduce((s,l)=>s+l.value*l.pct/100,0);Object.assign(i,{kind:'claim',projectId:'p4',claimNo:++cn,retention:5,prev:td,attn:'Agnė Vaitkutė',lines,history:[{at:i.issued+'T09:00:00Z',by:'Vaida Jankauskienė',what:'Created as draft'}]});td=t})}
flights.forEach(f=>{if(['f7','f8','f9','f10'].includes(f.id)){const w=workers.find(x=>x.id===f.workerId);f.ticketUrl=mkTicket(f,w);f.ticketName='e-ticket_'+f.ref+'_'+f.date+'.svg';f.ticketType='image/svg+xml';f.ticketAt='2026-12-10'}});
const payslips=workers.map(w=>{const st=stays.find(x=>x.workerId===w.id&&x.checkIn<='2026-11-30'&&(!x.checkOut||x.checkOut>='2026-11-01'));const x={id:'ps-2026-11-'+w.id,workerId:w.id,period:'2026-11',hours:160,ot:nov[w.id],wage:w.wage,deduction:st?st.deduction:0,status:'paid',paidOn:'2026-12-10'};if(w.payType==='monthly'){Object.assign(x,{payType:'monthly',regPay:w.salary,otPay:0})}if(w.payType==='daily'){Object.assign(x,{payType:'daily',days:20,regPay:20*w.dayRate,otPay:Math.round(nov[w.id]*w.dayRate/8*1.5*100)/100})}return x});
payslips.forEach(p=>{if(p.workerId==='w10')Object.assign(p,{profile:'lt',payType:'monthly',ltSalary:2100,wDays:20,wdTotal:20,hours:160,ot:0,otPay:0,regPay:2100})});
{let sb=0;payslips.forEach(p=>{const w=workers.find(x=>x.id===p.workerId);if(w&&w.taxProfile==='sub'){p.docNo='SB-202611-'+String(++sb).padStart(3,'0');p.issued='2026-11-30';p.profile='sub';p.vatMode=w.vatMode||''}})}
const costs=[];let k=1;
houses.forEach(h=>{['2026-11','2026-12'].forEach(m=>{costs.push({id:'co'+k++,category:'Housing',vatRate:h.landlord.includes('private')?'0':'21',supplier:h.landlord,ref:'Rent '+h.name+' '+m,date:m+'-01',due:m+'-15',amount:h.rent,status:m==='2026-11'?'paid':(h.id==='hs2'?'paid':'unpaid')})})});
costs.push({id:'co'+k++,category:'Cars',supplier:'Baltic Fleet Leasing UAB',ref:'Lease invoice BFL-88213 (6 vehicles, Dec)',date:'2026-12-01',due:'2026-12-20',amount:3400,status:'unpaid'});
costs.push({id:'co'+k++,category:'Cars',supplier:'Circle K Lietuva',ref:'Fuel cards, November',date:'2026-12-03',due:'2026-12-17',amount:1862.4,status:'unpaid'});
costs.push({id:'co'+k++,category:'Cars',supplier:'Baltic Fleet Leasing UAB',ref:'Lease invoice BFL-87102 (6 vehicles, Nov)',date:'2026-11-01',due:'2026-11-20',amount:3400,status:'paid'});
costs.push({id:'co'+k++,category:'Other',supplier:'Saugus Darbas UAB',ref:'Safety boots and PPE, 12 sets',projectId:'p1',date:'2026-11-18',due:'2026-12-02',amount:1134,status:'paid'});
costs.push({id:'co-sub1',category:'Subcontractor',vatRate:'rc',supplier:'Nordline Scaffolding Oy',ref:'Invoice NS-4471, scaffold hire November',date:'2026-12-02',due:'2026-12-16',amount:4180,status:'unpaid'});
const MB=(id,sectionId,supplier,ref,date,amount,status)=>costs.push({id,category:'Materials',vatRate:'21',supplier,ref,date,due:date.slice(0,8)+'28',amount,status,projectId:'p4',sectionId});
MB('co-m1','sc1','Kabelių Takai UAB','Cable tray, hangers and fire-stop collars, Level 1','2026-11-05',3450,'paid');
MB('co-m2','sc1','Elektros Prekyba UAB','FE180 2x1.5 fire-rated cable, 800 m','2026-11-10',1960,'paid');
MB('co-m3','sc1','Elektros Prekyba UAB','Glands, ferrules and terminal blocks','2026-12-02',415,'unpaid');
MB('co-m4','sc2','Elektros Prekyba UAB','FE180 fire-rated cable for the alarm loop, 1,200 m','2026-12-08',2280,'unpaid');
MB('co-m5','sc3','Kabelių Takai UAB','Cable tray and hangers, Level 2','2026-12-10',2150,'unpaid');
MB('co-m6','sc4','Matavimo Technika UAB','Calibration of the installation tester','2026-11-20',280,'paid');
costs.push({id:'co-vca',category:'Other',supplier:'Saugaus Darbo Centras UAB',ref:'VCA course and site induction, 4 people',date:'2026-11-24',due:'2026-12-08',amount:640,status:'paid',projectId:'p4'});
costs.push({id:'co'+k++,category:'Flights',supplier:'Kelionių Centras UAB',ref:'Christmas trips: Dela Cruz, Kumar',date:'2026-12-05',due:'2026-12-15',amount:1598,status:'unpaid'});
const rates=workers.map((w,i)=>{const p=projects.find(x=>x.id===w.projectId);const bill=w.id==='w1'?50:Math.round((p.rate+[0,1.5,-1,2.5][i%4])*100)/100;return {id:w.id+'_'+p.id,workerId:w.id,projectId:p.id,bill,billOt:w.id==='w1'?62:Math.round(bill*1.25*100)/100,pay:w.id==='w1'?18:w.wage,payOt:0,updated:'2026-12-01'}});
const cusers=[
{id:'cu1',clientId:'c1',name:'Rimantas Jonaitis',jobTitle:'Production manager',email:'r.jonaitis@balticsteel.example',phone:'+370 600 11223',role:'commercial',projectIds:[]},
{id:'cu2',clientId:'c1',name:'Paulius Grigas',jobTitle:'Hall B supervisor',email:'p.grigas@balticsteel.example',phone:'+370 600 11240',role:'site',projectIds:['p1']},
{id:'cu3',clientId:'c1',name:'Eglė Bartkė',jobTitle:'Warehouse project lead',email:'e.bartke@balticsteel.example',phone:'+370 600 11251',role:'site',projectIds:['p5']},
{id:'cu4',clientId:'c2',name:'Ingrida Petrauskienė',jobTitle:'HR director',email:'i.petrauskiene@nordicship.example',phone:'+370 600 44556',role:'commercial',projectIds:[]},
{id:'cu5',clientId:'c2',name:'Tomas Stankus',jobTitle:'Dock 3 foreman',email:'t.stankus@nordicship.example',phone:'+370 600 44570',role:'site',projectIds:['p2']},
{id:'cu6',clientId:'c3',name:'Darius Kazlauskas',jobTitle:'Operations manager',email:'d.kazlauskas@agrofoods.example',phone:'+370 600 77889',role:'commercial',projectIds:[]},
{id:'cu7',clientId:'c4',name:'Agnė Vaitkutė',jobTitle:'Commercial manager',email:'a.vaitkute@amberenergy.example',phone:'+370 600 99001',role:'commercial',projectIds:[]},
{id:'cu8',clientId:'c4',name:'Mindaugas Rutkus',jobTitle:'Site manager, Kuršėnai',email:'m.rutkus@amberenergy.example',phone:'+370 600 99015',role:'site',projectIds:['p4']}];

const tools=[
{id:'t1',name:'Hilti TE 30 rotary hammer',category:'Power tool',serial:'HT30-55102',value:780,serviceDue:'2027-03-01',status:'issued',workerId:'w8',issuedOn:'2026-09-21',projectId:'p4'},
{id:'t2',name:'Kemppi X5 MIG welder',category:'Welding',serial:'KX5-20811',value:4200,serviceDue:'2026-12-20',status:'issued',workerId:'w1',issuedOn:'2026-09-01',projectId:'p1'},
{id:'t3',name:'Kemppi X5 MIG welder',category:'Welding',serial:'KX5-20812',value:4200,serviceDue:'2027-02-15',status:'issued',workerId:'w12',issuedOn:'2026-09-08',projectId:'p1'},
{id:'t4',name:'Fluke 1664 FC installation tester',category:'Measuring',serial:'FL1664-7731',value:1650,serviceDue:'2027-01-10',status:'issued',workerId:'w7',issuedOn:'2026-09-15',projectId:'p4'},
{id:'t5',name:'Makita 18V cordless drill set',category:'Power tool',serial:'MK18-3391',value:320,serviceDue:'',status:'issued',workerId:'w11',issuedOn:'2026-09-15',projectId:'p4'},
{id:'t6',name:'Bosch GLL laser level',category:'Measuring',serial:'BGLL-1180',value:540,serviceDue:'2026-12-05',status:'repair',workerId:'',projectId:''},
{id:'t7',name:'Full body safety harness',category:'Safety equipment',serial:'SH-0044',value:160,serviceDue:'2027-05-01',status:'issued',workerId:'w9',issuedOn:'2026-09-01',projectId:'p2'},
{id:'t8',name:'Chain block 2 t',category:'Lifting',serial:'CB2-901',value:410,serviceDue:'2026-12-28',status:'store',workerId:'',projectId:''},
{id:'t9',name:'Aluminium scaffold tower',category:'Access / ladders',serial:'AST-12',value:1250,serviceDue:'2027-04-30',status:'store',workerId:'',projectId:'p2'},
{id:'t10',name:'Angle grinder 125 mm',category:'Power tool',serial:'AG125-662',value:140,serviceDue:'',status:'lost',workerId:'',projectId:'p3',notes:'Reported missing 28 Nov'}];
const diary=[
{id:'dy-20261211-p1',projectId:'p1',date:'2026-12-11',author:'Rasa Vaitkienė',headcount:3,weather:'Cloudy',temp:-2,work:'Welded columns C4 to C7 in Hall B. Started bracing on grid line 3.',delays:'',incident:'',deliveries:'Steel delivery from Baltic Steelworks at 10:00.',photos:[]},
{id:'dy-20261210-p1',projectId:'p1',date:'2026-12-10',author:'Rasa Vaitkienė',headcount:3,weather:'Snow',temp:-4,work:'Columns C1 to C3 finished and checked by QC.',delays:'Crane not available until 11:00 because of snow.',incident:'',deliveries:'',photos:[]},
{id:'dy-20261211-p2',projectId:'p2',date:'2026-12-11',author:'Laura Stankevičienė',headcount:3,weather:'Wind',temp:1,work:'Block 14 side shell fitting, 60% done.',delays:'',incident:'Near miss: unsecured plate moved in the wind. Toolbox talk held at 13:00.',deliveries:'',photos:[]},
{id:'dy-20261211-p4',projectId:'p4',date:'2026-12-11',author:'Laura Stankevičienė',headcount:3,weather:'Sunny',temp:-1,work:'Level 1: termination done SD05 to SD07, cabling pulled on the fire alarm loop.',delays:'',incident:'',deliveries:'FE180 fire-rated cable delivered, stored in container 2.',photos:[]},
{id:'dy-20261210-p3',projectId:'p3',date:'2026-12-10',author:'Laura Stankevičienė',headcount:3,weather:'Cloudy',temp:0,work:'Packing line 2 running both shifts. Training for a new line leader.',delays:'Line 3 stopped 40 min for a belt change.',incident:'',deliveries:'',photos:[]}];
const clocks=[
{id:'ck1',workerId:'w1',projectId:'p1',in:'2026-12-12T07:02',inLoc:{lat:54.90672,lng:23.97541,acc:12},out:'',outLoc:null},
{id:'ck2',workerId:'w12',projectId:'p1',in:'2026-12-12T07:05',inLoc:{lat:54.90661,lng:23.97520,acc:15},out:'',outLoc:null},
{id:'ck3',workerId:'w9',projectId:'p2',in:'2026-12-12T06:58',inLoc:null,out:'',outLoc:null}];
const leave=[
{id:'lv1',workerId:'w4',projectId:'p2',type:'rotation',travel:'both',from:'2026-12-19',to:'2027-01-04',fromCity:'Vilnius',toCity:'Manila',note:'',status:'approved',created:'2026-11-20',decidedBy:'Laura Stankevičienė',decidedAt:'2026-11-21'},
{id:'lv2',workerId:'w3',projectId:'p2',type:'rotation',travel:'both',from:'2026-12-22',to:'2027-01-08',fromCity:'Vilnius',toCity:'Delhi',note:'Morning flight if possible',status:'approved',created:'2026-11-24',decidedBy:'Laura Stankevičienė',decidedAt:'2026-11-25'},
{id:'lv3',workerId:'w7',projectId:'p4',type:'holiday',travel:'none',from:'2026-12-24',to:'2027-01-03',fromCity:'',toCity:'',note:'Going home to Lviv by bus for Christmas',status:'requested',created:'2026-12-11'},
{id:'lv4',workerId:'w9',projectId:'p2',type:'rotation',travel:'both',from:'2027-01-15',to:'2027-02-01',fromCity:'Vilnius',toCity:'Manila',note:'',status:'approved',created:'2026-12-05',decidedBy:'Rasa Vaitkienė',decidedAt:'2026-12-06'},
{id:'lv5',workerId:'w12',projectId:'p1',type:'holiday',travel:'none',from:'2026-10-19',to:'2026-10-23',fromCity:'',toCity:'',note:'',status:'approved',created:'2026-10-01',decidedBy:'Rasa Vaitkienė',decidedAt:'2026-10-02'},
{id:'lv6',workerId:'w6',projectId:'p3',type:'rotation',travel:'both',from:'2027-01-29',to:'2027-02-14',fromCity:'Riga',toCity:'Tashkent',note:'My sister’s wedding is on 6 Feb',status:'requested',created:'2026-12-12'}];
flights.forEach(f=>{if(f.id==='f7'||f.id==='f8')f.leaveId='lv1';if(f.id==='f9'||f.id==='f10')f.leaveId='lv2'});
const settings=[{id:'features',clock:true},{id:'company',name:'GTGlobal Engineering',tagline:'Electrical engineering and workforce',email:'info@gtglobaleng.com',web:'gtglobaleng.com',retention:5}];
const tasks=(()=>{const out=[];const ST=['Containment','Cabling','Termination','Testing'];
 const NOTE={Containment:'Tray fixed above the ceiling, fire-stopped at the wall',Cabling:'FE180 cable pulled and labelled',Termination:'Both ends terminated, glands tight',Testing:'IR test 500 V, all readings above 200 MΩ'};
 const W=['Ivan Melnyk','Bohdan Shevchenko'];
 const ph=[['Level 1 smoke dampers','2026-11-02',4,['L1-SD01','L1-SD02','L1-SD03','L1-SD04','L1-SD05','L1-SD06','L1-SD07','L1-SD08'],[4,4,4,4,3,3,2,1]],
  ['Level 1 fire alarm loop','2026-11-23',4,['L1-FAP','L1-D01','L1-D02','L1-D03','L1-MCP1','L1-S01'],[3,2,2,1,0,0]],
  ['Level 2 smoke dampers','2026-12-14',4,['L2-SD01','L2-SD02','L2-SD03','L2-SD04','L2-SD05'],[1,0,0,0,0]]];
 let k=0;const add=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
 ph.forEach(([phase,st,step,L,dn],pi)=>L.forEach((c,i)=>{const from=c,to='';const start=add(st,i*step),end=add(start,step+2);const done={},log=[];
  ST.slice(0,dn[i]).forEach((s,j)=>{let d=add(start,j*2);if(d>'2026-12-12')d='2026-12-1'+(1+j%2);const by=W[(i+j)%2];const note=(i+j)%3===0?NOTE[s]:'';done[s]={d,at:d+'T1'+(4+j)+':00:00Z',by,note,photo:''};log.push({d,at:d+'T1'+(4+j)+':00:00Z',s,by,note})});
  out.push({id:'cr'+(++k),projectId:'p4',phase,from,to,seq:i+1,start,end,done,log})}));return out})();
const pd=(id,projectId,title,category,ref,rev,status,date,share)=>({id,projectId,title,category,ref,rev,status,date,share,fileUrl:'',fileName:'',fileType:'',by:'Laura Stankevičienė'});
const pdocs=[
pd('pd1','p4','Level 1 smoke damper wiring schematic','Drawings','AEC-E-L1-201','C','approved','2026-10-20',true),
pd('pd2','p4','Level 1 containment layout','Drawings','AEC-E-L1-110','B','approved','2026-10-22',true),
pd('pd3','p4','Level 2 smoke damper wiring schematic','Drawings','AEC-E-L2-201','A','issued','2026-12-04',true),
pd('pd4','p4','Cable schedule, fire and smoke systems','Drawings','AEC-E-CS-001','D','issued','2026-12-01',true),
pd('pd5','p4','RAMS: cable pulling and work at height','RAMS / method statements','GTG-RAMS-052','2','approved','2026-10-28',true),
pd('pd6','p4','Inspection and test plan, electrical','Quality (ITP, test reports)','GTG-ITP-011','1','approved','2026-10-28',true),
pd('pd7','p4','IR test sheets L1 SD01–SD04','Quality (ITP, test reports)','TR-L1-01','1','issued','2026-12-10',true),
pd('pd8','p4','Electrician qualification certificates','Certificates','EQ-2026','1','approved','2026-10-15',true),
pd('pd9','p4','Subcontract and rates','Contract and variations','SC-AEC-2026','1','approved','2026-09-01',false)];

const variations=[
{id:'vr1',projectId:'p4',no:1,title:'Extra smoke damper L1-SD09 in the stair core',ref:'AEC-SI-014',date:'2026-11-18',billing:'fixed',value:2500,cost:1600,status:'approved',approvedOn:'2026-11-21',note:''},
{id:'vr2',projectId:'p4',no:2,title:'Move fire alarm call points after the partition change',desc:'Move 6 manual call points and 2 sounders on Level 1 to the new partition line, re-terminate and retest the loop.',ref:'AEC-SI-019',date:'2026-12-04',billing:'hourly',hours:36,rate:45,cost:780,status:'approved',approvedOn:'2026-12-08',note:'',sentOn:'2026-12-05',sentBy:'Laura Stankevičienė',clientSign:{ok:true,name:'Agnė Vaitkutė',cuserId:'cu7',at:'2026-12-08T09:14:00Z',sig:'',value:1620},clientNote:''},
{id:'vr3',projectId:'p4',no:3,title:'Temporary power for the Level 2 fit-out',desc:'Supply and fit a 63 A temporary distribution board on Level 2 with four 16 A outlets, cable it from the main board, test and certify it, and remove it when the fit-out ends.',ref:'',date:'2026-12-10',billing:'fixed',value:1850,cost:1150,status:'quoted',approvedOn:'',note:'Site manager asked for it on the walk-round',sentOn:'2026-12-11',sentBy:'Laura Stankevičienė'},
{id:'vr4',projectId:'p4',no:4,title:'Extra emergency lighting in the plant room',desc:'Four maintained LED emergency fittings in the Level 2 plant room, wired from the local circuit and added to the monthly test.',ref:'',date:'2026-12-12',billing:'fixed',value:980,cost:610,status:'quoted',approvedOn:'',note:''}];
const snags=[
{id:'sn1',projectId:'p4',no:1,title:'Cable tray cover missing at grid C4',location:'Level 1, corridor C',status:'closed',raisedBy:'Mindaugas Rutkus',raisedRole:'client',raisedOn:'2026-12-01',due:'2026-12-05',assignee:'w8',photos:[],fixedBy:'Sanjay Patel',fixedOn:'2026-12-04',fixNote:'Cover fitted and screwed down',fixPhotos:[],closedBy:'Mindaugas Rutkus',closedOn:'2026-12-08',closedRole:'client'},
{id:'sn2',projectId:'p4',no:2,title:'Missing label on fire alarm panel loop 2',location:'Level 1, riser cupboard',status:'fixed',raisedBy:'Laura Stankevičienė',raisedRole:'manager',raisedOn:'2026-12-05',due:'2026-12-12',assignee:'w7',photos:[],fixedBy:'Ivan Melnyk',fixedOn:'2026-12-11',fixNote:'Engraved label fitted to loop 2 and the zone chart updated',fixPhotos:[]},
{id:'sn3',projectId:'p4',no:3,title:'Damper L1-SD03 actuator cable not clipped above the ceiling',location:'Level 1, corridor C, ceiling void',status:'open',raisedBy:'Mindaugas Rutkus',raisedRole:'client',raisedOn:'2026-12-09',due:'2026-12-16',assignee:'w8',photos:[],note:'About 2 m of cable hanging loose next to the damper.'},
{id:'sn4',projectId:'p4',no:4,title:'Scratched paint on the access panel of L1-SD07',location:'Level 1, stair core',status:'open',raisedBy:'Mindaugas Rutkus',raisedRole:'client',raisedOn:'2026-12-10',due:'2026-12-12',assignee:'w7',photos:[]}];
const quotes=[
{id:'qt1',no:'Q-2026-004',clientId:'c4',title:'Fire and smoke control electrics',site:'Kuršėnai, Šiauliai district',type:'subcontracting',date:'2026-08-20',validUntil:'2026-09-19',start:'2026-09-15',end:'2027-02-28',status:'won',wonOn:'2026-09-02',sentOn:'2026-08-21',projectId:'p4',labourRate:21,oCars:4500,oHousing:3000,oFlights:1200,oOther:0,retention:5,payDays:30,notes:'Includes containment, cabling, termination and testing of the smoke dampers and the fire alarm loop on Levels 1 and 2. Excludes builder\'s work and fire stopping.',sections:[{id:'qs1',name:'Level 1 smoke dampers',value:30000,hours:640,materials:5200},{id:'qs2',name:'Level 1 fire alarm loop',value:18000,hours:380,materials:3600},{id:'qs3',name:'Level 2 smoke dampers',value:22000,hours:470,materials:4300},{id:'qs4',name:'Testing, commissioning and documentation',value:5000,hours:80,materials:300}]},
{id:'qt2',no:'Q-2026-011',clientId:'c1',title:'Hall C cable containment and lighting',site:'Kaunas FEZ, Hall C',type:'subcontracting',date:'2026-12-02',validUntil:'2027-01-01',start:'2027-01-18',end:'2027-04-30',status:'sent',sentOn:'2026-12-02',labourRate:20.5,oCars:2400,oHousing:3600,oFlights:0,oOther:600,retention:5,payDays:30,notes:'Based on drawings E-201 to E-214 rev. B. Lifting platforms by the client.',sections:[{id:'qs5',name:'Cable tray and ladder, Hall C',value:26000,hours:520,materials:7800},{id:'qs6',name:'LED high-bay lighting',value:18500,hours:300,materials:9200},{id:'qs7',name:'Small power and sockets',value:9400,hours:210,materials:2100},{id:'qs8',name:'Testing and certification',value:3200,hours:60,materials:150}]},
{id:'qt3',no:'Q-2026-012',clientId:'',prospect:'Nordlys Data Centre UAB',title:'Data hall 2: busbar and rack power',site:'Vilnius, data hall 2',type:'subcontracting',date:'2026-12-11',validUntil:'2027-01-10',start:'2027-02-01',end:'2027-05-31',status:'draft',labourRate:22,oCars:3000,oHousing:5400,oFlights:1600,oOther:1200,retention:5,payDays:45,notes:'',sections:[{id:'qs9',name:'Busbar trunking, two runs A and B',value:41000,hours:760,materials:14000},{id:'qs10',name:'Rack PDUs and tap-off units',value:22000,hours:420,materials:6500},{id:'qs11',name:'Containment and earthing',value:12500,hours:300,materials:2800},{id:'qs12',name:'Testing, thermal scans and handover files',value:6000,hours:120,materials:300}]},
{id:'qt4',no:'Q-2026-009',clientId:'c2',title:'Dock 3 welding crew, 6 welders for 4 months',site:'Klaipėda, Dock 3',type:'recruitment',date:'2026-10-14',validUntil:'2026-11-13',status:'lost',lostOn:'2026-11-05',lostWhy:'Price: another agency was €2.10/h cheaper',labourRate:21.5,oCars:3200,oHousing:9600,oFlights:3600,oOther:0,retention:0,payDays:30,notes:'',sections:[{id:'qs13',name:'Six MIG/MAG welders, about 3,800 hours',value:102600,hours:3800,materials:0}]}];
const pos=[
{id:'po1',projectId:'p4',no:'PO-004',supplier:'Kabelių Takai UAB',desc:'Cable tray and hangers, Level 2',sectionId:'sc3',value:3480,date:'2026-12-02',due:'2026-12-16',status:'ordered'},
{id:'po2',projectId:'p4',no:'PO-005',supplier:'Elektros Prekyba UAB',desc:'FE180 fire-rated cable for Level 2, 900 m',sectionId:'sc3',value:2160,date:'2026-12-07',due:'2026-12-14',status:'delivered'},
{id:'po3',projectId:'p4',no:'PO-006',supplier:'Matavimo Technika UAB',desc:'Hire of a loop tester for commissioning',sectionId:'sc4',value:420,date:'2026-12-09',due:'2027-01-11',status:'ordered'}];
invoices.filter(i=>i.kind==='claim'&&i.projectId==='p4').forEach(i=>{if(i.claimNo===1){i.certOn=i.issued}else if(i.claimNo===2){const lines=i.lines||[];const t=lines.reduce((a,l)=>a+l.value*l.pct/100,0)-(i.prev||0);i.certified=Math.round(t*0.96);i.certOn=i.issued}});
const terms=[{id:'tm1',workerId:'w5',by:'worker',ground:'dk55',lastDay:'2027-01-08',reason:'Going back home to study from January.',created:'2026-12-11',status:'requested',decidedBy:'',decidedAt:''}];
requests.push({id:'rqc1',workerId:'w12',templateId:'',name:'Work contract',kind:'sign',docType:'Contract',isContract:1,needsExpiry:false,note:'Please read your new work contract for the next project and sign it.',due:'2026-12-17',status:'open',created:'2026-12-12',cStart:'2026-12-18',cType:'fixed',cEnd:'2027-06-30',cPos:'Welder',fileName:'Work_contract_sample.pdf',body:'WORK CONTRACT\n\nEmployer: GTGlobal Engineering\nWorker: (sample)\nPosition: Welder\nWork starts: 18 Dec 2026\nContract: fixed-term, until 30 Jun 2027\n\nBy signing here you confirm that you have read the contract and agree to it.',carId:''});
requests.push({id:'rqc2',workerId:'w10',templateId:'',name:'Work contract',kind:'sign',docType:'Contract',isContract:1,needsExpiry:false,note:'Your new contract.',due:'2026-12-14',status:'signed',created:'2026-12-09',signedAt:'2026-12-10',signedName:'(sample)',cStart:'2026-12-15',cType:'open',cEnd:'',cPos:'Quality controller',fileName:'Work_contract_sample.pdf',body:'WORK CONTRACT\n\nSample contract text.',carId:''});
const sdn=[];
projects.forEach(p=>{if(p.id==='p4')p.country='LT'});
// Austria sample (fictional): a posted electrician on a Vienna data centre job, paid below the KV minimum to show the check
clients.push({id:'c5',type:'subcontracting',name:'Donaustadt Rechenzentrum Bau GmbH',code:'FN 512334 x',vat:'ATU71234567',address:'Seestadtstraße 27, 1220 Wien, Austria',contact:'Katharina Huber',email:'k.huber@donaustadt-rz.example',phone:'+43 660 1234567',terms:30});
projects.push({id:'p6',name:'Data centre electrical fit-out',clientId:'c5',site:'Wien 22, Seestadt, Hall DC2',country:'AT',reqs:['a1','zko3','induction'],mainContractor:'Donaustadt Rechenzentrum Bau GmbH',atUid:'ATU71234567',rate:34,otRate:44,start:'2026-12-07',end:'2027-05-28',status:'active',type:'subcontracting',contractValue:90000,targetMargin:18,bWages:52000,bCars:3000,bHousing:9000,bFlights:2500,bOther:2000});
workers.push({id:'w13',first:'Lukas',last:'Žemaitis',position:'Electrician',nat:'Lithuania',projectId:'p6',wage:16.5,payType:'hourly',taxProfile:'a1',kind:'employee',status:'active',start:'2026-12-07',phone:'+370 612 48820',email:'lukas.zemaitis@mail.example',dob:'1991-05-17',personalCode:'39105170125',homeAddress:'Vytauto g. 21, Alytus, Lithuania',ltAddress:'Vytauto g. 21, Alytus',a1No:'LT-A1-2026-131877',a1Expiry:'2027-06-30',kvGroup:'3',sodra1At:'2026-12-04',profCode:'7411',npd:false,clear:{p6:{ind:'2026-12-07',indBy:'Katharina Huber',zko3:'ZKO3-2026-W-440198',zko3On:'2026-12-03'}}});
[7,8,9,10,11].forEach(d=>hours.push({id:'h-202612'+pad(d)+'-w13',workerId:'w13',projectId:'p6',date:'2026-12-'+pad(d),start:'07:00',end:d===9?'17:30':'15:30',hours:d===9?10:8,ot:d===9?2:0,status:d<=8?'approved':'pending',note:''}));
const jobs=[{id:'jb1',projectId:'p4',name:'Wire Level 2 smoke dampers',stage:'Cabling',taskIds:['cr15','cr16','cr17','cr18','cr19'],crew:['w7','w11'],end:'2026-12-23',note:'FE180 from the Level 2 riser. Label both ends.',by:'Laura Stankevičienė',created:'2026-12-11'},
 {id:'jb2',projectId:'p4',name:'Containment Level 2',stage:'Containment',taskIds:['cr16','cr17','cr18','cr19'],crew:['w11','w8'],end:'2026-12-18',note:'',by:'Laura Stankevičienė',created:'2026-12-11'},
 {id:'jb3',projectId:'p4',name:'Terminate fire alarm loop',stage:'Termination',taskIds:['cr9','cr10','cr11','cr12','cr13','cr14'],crew:['w7'],end:'2026-12-21',note:'',by:'Laura Stankevičienė',created:'2026-12-08'}];
const issues=[{id:'is1',projectId:'p4',workerId:'w11',taskId:'cr17',title:'No tray brackets left for Level 2',note:'We need about 40 more brackets to finish the containment on L2-SD03 to L2-SD05.',photos:[],status:'open',raisedBy:'Bohdan Shevchenko',raisedRole:'worker',raisedOn:'2026-12-14',at:'2026-12-14T07:40:00Z'}];
const SZ=[['L','L','52','44'],['XL','XL','54','45'],['M','M','48','42'],['M','L','50','41'],['L','L','52','43'],['S','S','46','38'],['L','XL','52','44'],['M','M','48','42']];
const wsizes=SZ.map(([jacket,tshirt,trousers,boots],i)=>({id:'sz-w'+(i+1),workerId:'w'+(i+1),jacket,tshirt,trousers,boots,updated:'2026-11-'+String(10+i).padStart(2,'0'),by:i%2?'worker':'Office'}));
const workwear=[['w1','jacket','L',1,'2026-09-02',65],['w1','boots','44',1,'2026-09-02',89],['w1','tshirt','L',3,'2026-09-02',9],['w2','jacket','XL',1,'2026-09-09',65],['w2','trousers','54',2,'2026-09-09',42],['w3','boots','42',1,'2026-08-18',89],['w4','hivis','M',1,'2026-08-18',6],['w5','trousers','52',2,'2026-10-02',42],['w6','helmet','',1,'2026-10-06',18]].map(([workerId,item,size,qty,givenOn,cost],i)=>({id:'ww'+(i+1),workerId,item,size,qty,givenOn,cost,status:'given',givenBy:'Office',created:givenOn}));
workwear.push({id:'ww20',workerId:'w4',item:'boots',size:'41',qty:1,status:'requested',created:'2026-12-15',note:'Old pair worn through'},{id:'ww21',workerId:'w7',item:'tshirt',size:'XL',qty:2,status:'requested',created:'2026-12-16'});
return {wsizes,workwear,jobs,issues,bank:[],audit:[],dsr:[],pack:[],journal:[],quotes,snags,assets:[{id:'fa1',name:'VW Crafter van, LKM 482',acc:'1240',cost:28500,inUse:'2026-03-01',life:60,residual:3000,paidFrom:'4210'}],terms,sdn,variations,pos,leave,tasks,pdocs,settings,tools,diary,clocks,cusers,templates,requests,rates,clients,projects,workers,cars,houses,stays,flights,docs,hours,invoices,payslips,costs};
}
if(typeof module!=='undefined')module.exports=makeSeed;
