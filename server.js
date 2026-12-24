const PDFDocument=require("pdfkit"),nodemailer=require("nodemailer"),express=require("express"),{Pool}=require("pg"),session=require("express-session"),PgStore=require("connect-pg-simple")(session),bcrypt=require("bcryptjs"),helmet=require("helmet"),multer=require("multer");
const app=express(),upload=multer({storage:multer.memoryStorage(),limits:{fileSize:20*1024*1024}}),pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.NODE_ENV==="production"?{rejectUnauthorized:false}:false});
app.set("trust proxy",1);app.use(helmet({contentSecurityPolicy:false}));app.use(express.urlencoded({extended:true,limit:"15mb"}));app.use(express.json({limit:"15mb"}));app.use(session({store:new PgStore({pool,tableName:"user_sessions",createTableIfMissing:true}),secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",maxAge:43200000}}));
const Q=(s,p=[])=>pool.query(s,p),D=v=>{if(v&&v.Json!=null){try{return typeof v.Json==="string"?JSON.parse(v.Json):v.Json}catch{}}return v||{}},E=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),A=(req,res,n)=>req.session.user?n():res.redirect("/login");
async function init(){
  await Q("create table if not exists app_users(id bigserial primary key,email text unique not null,password_hash text not null,role text not null default 'admin',created_at timestamptz default now())");
  await Q("create table if not exists records(record_key text primary key,record_type text not null,payload jsonb not null,updated_at timestamptz default now())");
  await Q("create table if not exists invoice_photos(id bigserial primary key,invoice_key text not null references records(record_key) on delete cascade,filename text not null,mime text not null,photo bytea not null,created_at timestamptz default now())");
  await Q("create index if not exists invoice_photos_invoice_key_idx on invoice_photos(invoice_key)");
  await Q("create table if not exists receipts(id bigserial primary key,supplier text not null default '',receipt_date date,amount numeric(12,2),gst numeric(12,2),notes text not null default '',invoice_key text references records(record_key) on delete set null,filename text not null,mime text not null,file_data bytea not null,created_at timestamptz default now())");
  await Q("create index if not exists receipts_invoice_key_idx on receipts(invoice_key)");
  await Q("create table if not exists backups(id bigserial primary key,created_at timestamptz default now(),record_count int not null,payload jsonb not null)");
  await Q("create table if not exists invoice_share_links(token_hash text primary key,record_key text not null references records(record_key),expires_at timestamptz not null,created_at timestamptz not null default now())");
  let n=(await Q("select count(*)::int n from app_users")).rows[0].n;
  if(!n&&process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD)await Q("insert into app_users(email,password_hash) values($1,$2)",[process.env.ADMIN_EMAIL.toLowerCase(),await bcrypt.hash(process.env.ADMIN_PASSWORD,12)]);
  await Q("create table if not exists ga_employees(id bigserial primary key,name text not null,position text not null default '',weekly_hours numeric(5,2) not null check(weekly_hours between 0 and 38),start_date date,balance_date date,annual_open numeric(12,2) not null default 0,personal_open numeric(12,2) not null default 0)");
  await Q("create table if not exists ga_employee_leave(id bigserial primary key,employee_id bigint not null references ga_employees(id),kind text not null check(kind in ('annual','personal')),leave_date date not null,hours numeric(5,2) not null check(hours>0 and hours<=24))");
  await Q("insert into ga_employees(name,position,weekly_hours,start_date) select 'Brayden Weeks','Air Conditioning & Refrigeration Apprentice',38,date '2026-01-06' where not exists(select 1 from ga_employees)");
  await Q("update ga_employees set start_date=coalesce(start_date,date '2026-01-06'),balance_date=coalesce(start_date,date '2026-01-06') where name='Brayden Weeks' and balance_date is null and annual_open=0 and personal_open=0");
  await Q("create table if not exists ga_employee_bookings(id bigserial primary key,employee_id bigint not null references ga_employees(id),created_at timestamptz not null default now())");
  await Q("alter table ga_employee_leave add column if not exists booking_id bigint references ga_employee_bookings(id)");
  await Q("alter table ga_employees add column if not exists email text not null default ''");
  await Q("alter table ga_employees add column if not exists archived_at timestamptz");
  await Q("alter table ga_employees add column if not exists hourly_rate numeric(10,2)");
  await Q("alter table ga_employees add column if not exists leave_loading numeric(5,2) not null default 17.5");
  await Q("update ga_employees set hourly_rate=19 where name='Brayden Weeks' and hourly_rate is null");
  if(process.env.BRAYDEN_EMPLOYEE_EMAIL&&employeeEmailValid(process.env.BRAYDEN_EMPLOYEE_EMAIL))await Q("update ga_employees set email=$1 where name='Brayden Weeks' and email=''",[process.env.BRAYDEN_EMPLOYEE_EMAIL]);
  // No automatic creation of sample or customer-specific invoices on startup.
  // Import data only via explicit authenticated import after backup review.
}
function L(t,b,u){return `<!doctype html><html><head><meta name=viewport content="width=device-width,initial-scale=1"><title>${E(t)}</title><style>body{font-family:system-ui;margin:0;background:#f3f6f4;color:#17221c}header{background:#143b2a;color:#fff;padding:12px 22px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}header a{color:#fff;text-decoration:none}header .brand{font-size:18px;white-space:nowrap}header nav{display:flex;gap:7px;align-items:center;flex-wrap:wrap}header nav a{padding:9px 12px;border-radius:8px;background:#205239;white-space:nowrap}header nav a[aria-current=page]{background:#347b57;font-weight:700}header details{position:relative}header summary{cursor:pointer;padding:9px 12px;background:#205239;border-radius:8px;list-style:none}header summary::-webkit-details-marker{display:none}header .extra{position:absolute;right:0;top:42px;z-index:20;background:#143b2a;padding:10px;border-radius:10px;box-shadow:0 5px 18px #0004;display:grid;gap:5px;min-width:180px}header .extra a{display:block}.w{max-width:1180px;margin:auto;padding:22px}.c{background:#fff;padding:18px;border-radius:12px;margin-bottom:16px;box-shadow:0 1px 5px #0002}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.m{font-size:30px;font-weight:700}input,button{padding:10px;border:1px solid #ccd2d8;border-radius:7px}button{background:#176b45;color:#fff;border:0}button:disabled{opacity:.45;cursor:not-allowed!important}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;min-width:760px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left}small{color:#667}@media print{header,.noprint{display:none!important}.w{max-width:none;padding:0}.c{box-shadow:none}}.job{max-width:340px} @media(max-width:700px){.w{padding:14px}header{padding:12px 14px;gap:10px}header .brand{width:100%}header nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));width:100%;gap:5px}header nav a{font-size:12px;text-align:center;padding:11px 2px}header details{margin-left:auto}header .extra{right:0}.c{padding:12px}h1{font-size:32px}}</style></head><body>${u?'<header><b class="brand">Greenair Invoice</b><nav aria-label="Main navigation"><a href="/" data-nav="/">Home</a><a href="/r/invoice" data-nav="/r/invoice">Invoices</a><a href="/quote/convert" data-nav="/quote/convert">Quotes</a><a href="/receipts" data-nav="/receipts">Receipts</a></nav><details><summary>More &#9776;</summary><div class="extra"><a href="/employees">Employees</a><a href="/statements">Statements</a><a href="/schedule">Schedule</a><a href="/maintenance">Maintenance</a><a href="/r/customer">Customers</a><a href="/r/payment">Payments</a><a href="/square/settings">Square Payments</a><a href="/r/product">Products</a><a href="/backup">Backup / Import</a><a href="/logout">Logout</a></div></details></header><script>document.querySelectorAll("header nav a").forEach(a=>{if(location.pathname===a.dataset.nav||(a.dataset.nav==="/r/invoice"&&location.pathname.startsWith("/invoice"))||(a.dataset.nav==="/quote/convert"&&location.pathname.startsWith("/quote")))a.setAttribute("aria-current","page")});</script>':""}<main class=w>${b}</main><script>(function(){function enableSpellcheck(root){root.querySelectorAll("textarea,input").forEach(function(el){if(el.dataset.spellcheckReady)return;el.dataset.spellcheckReady="1";var type=(el.getAttribute("type")||"text").toLowerCase();if(el.tagName==="TEXTAREA"||["text","search"].includes(type)){el.setAttribute("spellcheck","true");el.setAttribute("lang","en-AU");el.setAttribute("autocapitalize","sentences");}})}enableSpellcheck(document);new MutationObserver(function(){enableSpellcheck(document)}).observe(document.body,{childList:true,subtree:true});})();</script></body></html>`}

/* Square sandbox: intentionally isolated from real invoice/payment records. */
const squareReady=()=>Boolean(process.env.SQUARE_SANDBOX_ACCESS_TOKEN&&process.env.SQUARE_SANDBOX_LOCATION_ID);
async function squareSandbox(path,body){
 const response=await fetch("https://connect.squareupsandbox.com/v2"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+process.env.SQUARE_SANDBOX_ACCESS_TOKEN,"Square-Version":"2026-11-18","Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 const data=await response.json();if(!response.ok)throw Error("Square sandbox request failed ("+response.status+")");return data;
}
app.get("/square/settings",(req,res)=>A(req,res,()=>{
 const ready=squareReady(),csrf=req.session.squareCsrf||(req.session.squareCsrf=require("crypto").randomBytes(32).toString("hex"));
 res.set("Cache-Control","no-store").send(L("Square Payments",'<h1>Square Payments</h1><div class=c><h2>Sandbox / test mode</h2><p>'+ (ready?'Sandbox credentials configured.':'Not connected. Set SQUARE_SANDBOX_ACCESS_TOKEN and SQUARE_SANDBOX_LOCATION_ID in the Render environment.')+'</p><p>Real payments are disabled. Test payments never modify invoices or payment balances.</p><form method=post action="/square/test"><input type=hidden name=csrf value="'+E(csrf)+'"><label>Test amount (AUD) <input type=number name=amount min=1 max=1000 step=.01 value=1 required></label> <button '+(ready?'':'disabled')+'>Create test checkout</button></form></div>',req.session.user));
}));
app.post("/square/test",(req,res)=>A(req,res,async()=>{
 if(!squareReady())return res.status(503).send("Square sandbox is not configured");
 if(!req.session.squareCsrf||req.body.csrf!==req.session.squareCsrf)return res.sendStatus(403);
 const raw=String(req.body.amount||"");if(!/^\d{1,4}(\.\d{1,2})?$/.test(raw))return res.sendStatus(400);
 const amount=Math.round(Number(raw)*100);if(amount<100||amount>100000)return res.sendStatus(400);
 try{
 const location=process.env.SQUARE_SANDBOX_LOCATION_ID,reference=require("crypto").randomUUID();
 const result=await squareSandbox("/online-checkout/payment-links",{idempotency_key:reference,quick_pay:{name:"Greenair sandbox test",price_money:{amount,currency:"AUD"},location_id:location},checkout_options:{allow_tipping:false}});
 const link=result.payment_link;if(!link?.order_id||!link.url||new URL(link.url).protocol!=="https:")throw Error("Missing Square checkout link");
 req.session.squareTest={order:link.order_id,amount,location,url:link.url};
 res.set("Cache-Control","no-store").send(L("Square test checkout",'<h1>Square test checkout</h1><div class=c><p>Test amount: A$'+E((amount/100).toFixed(2))+'</p><p><a href="'+E(link.url)+'" target="_blank" rel="noopener noreferrer"><button>Open Square sandbox checkout</button></a></p><p><a href="/square/test/status">Verify test payment</a></p><p>Use Square sandbox test card details only.</p></div>',req.session.user));
 }catch(e){console.error("Square sandbox checkout",e.message);res.status(502).send("Could not create Square sandbox checkout. Check credentials and AUD location.");}
}));
app.get("/square/test/status",(req,res)=>A(req,res,async()=>{
 const t=req.session.squareTest;if(!squareReady()||!t)return res.redirect("/square/settings");
 try{
 const {order}=await squareSandbox("/orders/"+encodeURIComponent(t.order));
 const ids=[...new Set((order?.tenders||[]).map(x=>x.payment_id||x.id).filter(Boolean))];
 let verified=false;for(const id of ids){const {payment:p}=await squareSandbox("/payments/"+encodeURIComponent(id));if(p?.status==="COMPLETED"&&p.order_id===t.order&&p.location_id===t.location&&p.amount_money?.currency==="AUD"&&Number(p.amount_money.amount)===t.amount)verified=true;}
 res.set("Cache-Control","no-store").send(L("Square test status",'<h1>Square test status</h1><div class=c><p>'+ (verified?'Verified completed sandbox payment.':'No matching completed sandbox payment found.')+'</p><p>No invoice balance was changed.</p><a href="/square/test/status">Refresh status</a> · <a href="/square/settings">Square settings</a></div>',req.session.user));
 }catch(e){console.error("Square sandbox verify",e.message);res.status(502).send("Unable to verify test payment.");}
}));
app.get("/health",async(req,res)=>{try{await Q("SELECT 1");res.json({ok:true,database:"connected"});}catch(e){console.error("health database unavailable",e.code||e.message);res.status(503).json({ok:false,database:"unavailable"});}});
app.get("/setup",async(req,res)=>{let n=(await Q("select count(*)::int n from app_users")).rows[0].n;if(n)return res.redirect("/login");res.send(L("Create Admin",'<div class=c style="max-width:460px;margin:60px auto"><h1>Create Greenair Admin</h1><p>This page disables itself after the first account is created.</p><form method=post><p><input name=email type=email placeholder="Admin email" required style="width:90%"></p><p><input name=password type=password minlength=12 placeholder="Password (12+ characters)" required style="width:90%"></p><p><input name=confirm type=password minlength=12 placeholder="Confirm password" required style="width:90%"></p><button>Create administrator</button></form></div>'))});
app.post("/setup",async(req,res)=>{let n=(await Q("select count(*)::int n from app_users")).rows[0].n;if(n)return res.redirect("/login");let email=(req.body.email||"").trim().toLowerCase(),pw=req.body.password||"";if(!email||pw.length<12||pw!==req.body.confirm)return res.status(400).send(L("Setup","<div class=c>Email is required, passwords must match, and password must be at least 12 characters.</div>"));try{await Q("insert into app_users(email,password_hash,role) values($1,$2,'admin')",[email,await bcrypt.hash(pw,12)]);req.session.user={email};res.redirect("/")}catch(e){res.status(400).send(L("Setup","<div class=c>Administrator setup could not be completed.</div>"))}});

app.get("/login",(req,res)=>res.send(L("Login",'<div class=c style="max-width:420px;margin:60px auto"><h1>Greenair Invoice</h1><form method=post><p><input name=email type=email placeholder=Email required></p><p><input name=password type=password placeholder=Password required></p><button>Sign in</button></form></div>')));
app.post("/login",async(req,res)=>{let u=(await Q("select * from app_users where email=$1",[(req.body.email||"").toLowerCase()])).rows[0];if(!u||!await bcrypt.compare(req.body.password||"",u.password_hash))return res.status(401).send(L("Login","<div class=c>Invalid login.</div>"));req.session.user={email:u.email};res.redirect("/")});app.get("/logout",(req,res)=>req.session.destroy(()=>res.redirect("/login")));
app.get("/",(req,res)=>A(req,res,async()=>{let body=`<style>.home{max-width:680px;margin:auto;text-align:center}.logo{background:linear-gradient(#087c19,#1e9c31,#075c13);color:#ddd;font-family:Georgia,serif;font-weight:700;font-size:clamp(42px,10vw,78px);letter-spacing:4px;padding:10px;border:3px solid #163d1d;text-shadow:2px 2px 3px #222;margin-bottom:12px}.subtitle{font-size:28px;font-weight:300;margin:12px 0 35px}.homebtn{display:block;background:#65b849;color:white;text-decoration:none;font-size:30px;font-weight:300;padding:34px 15px;margin:0 0 24px;border-radius:0;box-shadow:0 2px 3px #0002}.settings{display:block;background:#d9dcdb;color:#333;text-decoration:none;font-size:20px;padding:18px;margin-top:38px}.version{color:#999;margin-top:12px}@media(max-width:600px){.w{padding:14px}.homebtn{font-size:15px;padding:16px 8px;margin:0;border-radius:9px;min-height:50px}.subtitle{font-size:20px;margin:8px 0 18px}.logo{font-size:35px;letter-spacing:2px}.homegrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.settings{margin-top:15px;border-radius:9px}}</style><div class=home><div class=logo>GREENAIR</div><div class=subtitle>INVOICING</div><div class=homegrid><a class=homebtn href="/invoice/new">NEW INVOICE</a><a class=homebtn href="/quote/new">NEW QUOTE</a><a class=homebtn href="/quote/convert">CONVERT QUOTE TO INVOICE</a><a class=homebtn href="/r/customer">CLIENTS</a><a class=homebtn href="/r/invoice">VIEWED INVOICES</a><a class=homebtn href="/receipts">RECEIPTS</a><a class=homebtn href="/schedule">SCHEDULE</a><a class=homebtn href="/maintenance">MAINTENANCE</a><a class=homebtn href="/statements">STATEMENTS</a><a class=homebtn href="/employees">EMPLOYEES</a></div><a class=settings href="/backup">More / Settings</a><div class=version>Greenair Web Invoice • v0.4.0 • Secure cloud database</div></div>`;res.send(L("Greenair Invoicing",body,req.session.user))}));
app.get("/r/:type",(req,res)=>A(req,res,async()=>{let t=req.params.type.toLowerCase(),search=(req.query.q||"").trim(),p=[t],sql="select record_key,payload,updated_at from records where record_type=$1";if(search){sql+=" and payload::text ilike $2";p.push("%"+search+"%")}sql+=" order by updated_at desc limit 500";let rows=(await Q(sql,p)).rows;if(t==="customer"){const val=(v,...ks)=>{for(const k of ks)if(v[k]!=null&&String(v[k]).trim())return v[k];return ""};let body=rows.map(r=>{let v=D(r.payload),name=val(v,"Name","CustomerName","CompanyName","DisplayName","ContactName"),phone=val(v,"Phone","PhoneNumber","Mobile","MobileNumber","Telephone"),email=val(v,"Email","EmailAddress"),addr=val(v,"Address","StreetAddress","BillingAddress","PostalAddress");if(addr&&typeof addr==="object")addr=[addr.Line1,addr.Line2,addr.Suburb,addr.State,addr.Postcode].filter(Boolean).join(", ");let id=r.record_key.split(":").slice(1).join(":");return `<tr><td><a href="/edit/customer/${encodeURIComponent(id)}"><b>${E(name||"Unnamed customer")}</b></a></td><td>${E(phone)}</td><td>${E(email)}</td><td>${E(addr)}</td></tr>`}).join("");return res.send(L("Customers",`<h1>Customers</h1><p><a href="/customer/new"><button>+ New Customer</button></a> <a href="/customer/import"><button>Import Phone Contacts</button></a></p><div class=c><form><input name=q value="${E(search)}" placeholder="Search name, phone, email or address"><button>Search</button></form></div><div class="c scroll"><table><tr><th>Customer / Company</th><th>Phone</th><th>Email</th><th>Address</th></tr>${body}</table></div>`,req.session.user))}if(t==="payment"){
  const all=(await Q("select record_key,record_type,payload from records where record_type in ('invoice','payment') order by updated_at desc limit 5000")).rows;
  const invoices=all.filter(r=>r.record_type==="invoice"),payments=all.filter(r=>r.record_type==="payment");
  const value=(v,...keys)=>{for(const k of keys)if(v[k]!==undefined&&v[k]!==null&&String(v[k]).trim()!=="")return v[k];return ""};
  const num=x=>{const n=Number(String(x??"").replace(/[$,]/g,""));return Number.isFinite(n)?n:0};
  const money=x=>num(x).toLocaleString("en-AU",{style:"currency",currency:"AUD"});
  const day=x=>{if(!x)return "";const d=new Date(x);return isNaN(d.getTime())?"":d.toLocaleDateString("en-AU")};
  const today=new Date();today.setHours(0,0,0,0);
  const data=invoices.map(r=>{
    const v=D(r.payload),id=r.record_key.slice("invoice:".length),number=String(value(v,"Number","InvoiceNumber")||id),customer=String(value(v,"CustomerName","ClientName","Name")||"Customer not specified");
    const total=Math.max(0,num(value(v,"Total","GrandTotal","TotalAmount")));
    const related=payments.map(p=>D(p.payload)).filter(p=>[value(p,"InvoiceId","InvoiceID","InvoiceKey","InvoiceNumber","InvoiceNo")].some(k=>String(k)===id||String(k)===r.record_key||String(k)===number));
    const paidFromRecords=related.reduce((a,p)=>a+Math.max(0,num(value(p,"Amount","PaymentAmount","AmountPaid"))),0);
    const explicitPaid=value(v,"AmountPaid","PaidAmount","TotalPaid");
    const paid=explicitPaid!==""?Math.max(0,num(explicitPaid)):paidFromRecords;
    const rawStatus=String(value(v,"Status","PaymentStatus")).toLowerCase();
    const settled=rawStatus==="paid"||rawStatus==="6";
    const outstanding=settled?0:Math.max(0,total-paid);
    const due=value(v,"DueDate","PaymentDueDate"),dueTime=due?new Date(due):null;
    const status=settled||total>0&&outstanding<0.005?"Paid":paid>0?"Partially paid":dueTime&&!isNaN(dueTime)&&dueTime<today?"Overdue":"Unpaid";
    return {id,number,customer,total,paid:settled?total:paid,outstanding,status,due:day(due),lastPayment:day(value(related[0]||{},"PaymentDate","Date","PaidDate"))};
  });
  const filter=String(req.query.status||"all").toLowerCase();
  const term=search.toLowerCase();
  const filtered=data.filter(x=>(!term||[x.customer,x.number].some(v=>v.toLowerCase().includes(term)))&&(filter==="all"||filter==="paid"&&x.status==="Paid"||filter==="unpaid"&&x.status!=="Paid"||filter===x.status.toLowerCase().replace(/ /g,"-")));
  const received=data.reduce((a,x)=>a+x.paid,0),owing=data.reduce((a,x)=>a+x.outstanding,0);
  const cards=filtered.map(x=>`<article class="paycard"><div><a href="/invoice/view/${encodeURIComponent(x.id)}"><strong>${E(x.customer)}</strong></a><div class="muted">Invoice ${E(x.number)}</div></div><div class="payright"><strong>${E(money(x.total))}</strong><span class="paystatus ${x.status==="Paid"?"paid":x.status==="Overdue"?"overdue":"unpaid"}">${E(x.status)}</span></div><div class="paydetail">Received: ${E(money(x.paid))} &nbsp; Outstanding: ${E(money(x.outstanding))}${x.due?" &nbsp; Due: "+E(x.due):""}${x.lastPayment?" &nbsp; Last payment: "+E(x.lastPayment):""}</div></article>`).join("");
  const body=`<style>.paystats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.paystats .c{margin:0}.paystats strong{font-size:clamp(19px,4vw,30px);overflow-wrap:anywhere}.muted{color:#667;font-size:13px}.payfilters{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.payfilters a{background:#e9f1eb;color:#143b2a;padding:9px 14px;border-radius:8px;text-decoration:none}.payfilters a.active{background:#176b45;color:white}.paycard{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:16px;border-bottom:1px solid #ddd;overflow-wrap:anywhere}.payright{text-align:right}.paystatus{display:block;font-size:12px;font-weight:700;padding:3px 7px;border-radius:7px;background:#f5e7c8}.paystatus.paid{background:#d8f2df;color:#176b45}.paystatus.overdue{background:#fce0e0;color:#a52222}.paydetail{grid-column:1/-1;color:#526159;font-size:13px}.paysearch{display:flex;gap:8px}.paysearch input{min-width:0;flex:1}@media(max-width:480px){.paycard{padding:13px 4px}.paystats{gap:8px}.paystats .c{padding:10px}}</style><h1>Payments</h1><div class="paystats"><div class=c><div class=muted>Total received</div><strong>${E(money(received))}</strong></div><div class=c><div class=muted>Outstanding</div><strong>${E(money(owing))}</strong></div></div><div class=c style="margin-top:16px"><form class=paysearch method=get><input type=search name=q placeholder="Search customer or invoice" value="${E(search)}"><input type=hidden name=status value="${E(filter)}"><button>Search</button></form><nav class=payfilters>${[["all","All"],["paid","Paid"],["unpaid","Unpaid"],["partially-paid","Partially paid"],["overdue","Overdue"]].map(([key,label])=>`<a class="${filter===key?"active":""}" href="/r/payment?status=${key}&q=${encodeURIComponent(search)}">${label}</a>`).join("")}</nav></div><div class=c><h2>Invoice payments (${filtered.length})</h2>${cards||"<p>No matching invoices.</p>"}</div><p class=muted>Balances are calculated from available invoice and linked payment records. Check unmatched imported payments against original records.</p>`;
  return res.send(L("Payments",body,req.session.user));
}
if(t==="invoice"){const money=n=>"$"+Number(n||0).toLocaleString("en-AU",{minimumFractionDigits:2,maximumFractionDigits:2}),date=x=>{if(!x)return "";let d=new Date(x);return isNaN(d)?"":d.toLocaleDateString("en-AU")},desc=v=>{let a=Array.isArray(v.Items)?v.Items:[];return a.map(i=>i.Description||"").filter(Boolean).join("; ").slice(0,120)},status=v=>{let x=v.Status;return typeof x==="string"?x:(x===6?"Paid":x===0?"Draft":String(x??""))};let body=rows.map(r=>{let v=D(r.payload);let id=r.record_key.split(":").slice(1).join(":");return `<tr><td><a href="/invoice/view/${encodeURIComponent(id)}"><b>${E(v.Number||"")}</b></a></td><td>${E(v.CustomerName||"")}</td><td>${E(date(v.IssueDate))}</td><td class=job>${E(desc(v))}</td><td><b>${E(money(v.Total))}</b></td><td>${E(status(v))}</td></tr>`}).join("");return res.send(L("Invoices",`<h1>Invoices</h1><p><a href="/invoice/new"><button>+ New Invoice</button></a></p><div class=c><form><input name=q value="${E(search)}" placeholder="Search invoice, customer or job"><button>Search</button></form></div><div class="c scroll"><table><tr><th>Invoice No.</th><th>Customer</th><th>Date</th><th>Job / Description</th><th>Total</th><th>Status</th></tr>${body}</table></div>`,req.session.user))}res.send(L(t,`<h1>${E(t)}s</h1><div class=c><form><input name=q value="${E(search)}" placeholder=Search><button>Search</button></form></div><div class="c scroll"><table><tr><th>Record</th><th>Details</th></tr>${rows.map(r=>`<tr><td>${E(r.record_key)}</td><td><small>${E(JSON.stringify(r.payload).slice(0,400))}</small></td></tr>`).join("")}</table></div>`,req.session.user))}));
app.get("/invoice/edit/:id",(req,res)=>A(req,res,async()=>{
 const key="invoice:"+req.params.id,r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",[key])).rows[0];
 if(!r)return res.status(404).send("Invoice not found");
 const v=D(r.payload);if(String(v.Status).toLowerCase()==="paid"||(await invoicePaymentState(req.params.id,v)).paid>0)return res.status(409).send("Paid invoices cannot be edited");const items=Array.isArray(v.Items)?v.Items:[],line=i=>'<div class="line"><input name="Product" placeholder="Product" value="'+E(i.Product||"")+'"><input name="Description" placeholder="Description" value="'+E(i.Description||"")+'"><input name="Quantity" type="number" min="0" step=".01" value="'+E(i.Quantity??1)+'" oninput="calc()"><input name="UnitPrice" type="number" min="0" step=".01" value="'+E(i.UnitPrice??0)+'" oninput="calc()"><button type="button" onclick="this.parentElement.remove();calc()">Remove</button></div>';
 const body='<style>.line{display:grid;grid-template-columns:1fr 2fr 90px 110px auto;gap:8px;margin:8px 0}.line input{min-width:0;box-sizing:border-box;width:100%}@media(max-width:700px){.line{grid-template-columns:1fr 1fr}.line input:nth-child(2){grid-column:span 2}}</style><h1>Edit Invoice '+E(v.Number||"")+'</h1><div class=c><form method="post"><p><label>Customer name<br><input name="CustomerName" value="'+E(v.CustomerName||"")+'" required></label></p><p><label>Customer email<br><input name="CustomerEmail" type="email" value="'+E(v.CustomerEmail||"")+'"></label></p><p><label>Customer address<br><input name="CustomerAddress" value="'+E(v.CustomerAddress||"")+'" style="width:90%"></label></p><p><label>Order number<br><input name="OrderNumber" value="'+E(v.OrderNumber||'')+'"></label></p><p><label>Issue date<br><input name="IssueDate" type="date" value="'+E(String(v.IssueDate||"").slice(0,10))+'"></label></p><p><label>Status <select name="Status"><option>Draft</option><option>Sent</option><option>Accepted</option><option>Declined</option></select></label></p><h3>Invoice items (rates '+(v.GstExclusive===true?"excl. GST":"incl. GST – existing invoice")+')</h3><div id="lines">'+(items.length?items.map(line).join(""):line({}))+'</div><p><button type="button" onclick="addLine()">+ Add item</button></p><p>Subtotal (excl. GST): $<span id="sub"></span><br>GST (10%): $<span id="tax"></span><br><b>Total (including GST): $<span id="tot"></span></b></p><button type="submit">Save Invoice Changes</button> <a href="/invoice/view/'+encodeURIComponent(req.params.id)+'">Cancel</a></form></div><template id="newrow">'+line({})+'</template><script>document.querySelector("[name=Status]").value='+JSON.stringify(String(v.Status||"Draft"))+';function addLine(){lines.insertAdjacentHTML("beforeend",document.getElementById("newrow").innerHTML);calc()}function calc(){let t=0;document.querySelectorAll("#lines .line").forEach(r=>t+=(Number(r.querySelector("[name=Quantity]").value)||0)*(Number(r.querySelector("[name=UnitPrice]").value)||0));const exclusive='+JSON.stringify(v.GstExclusive===true)+',cents=Math.round((t+Number.EPSILON)*100),sub=exclusive?cents:Math.round(cents/1.1),gst=exclusive?Math.round(sub/10):cents-sub;document.getElementById("sub").textContent=(sub/100).toFixed(2);document.getElementById("tax").textContent=(gst/100).toFixed(2);document.getElementById("tot").textContent=((sub+gst)/100).toFixed(2)}calc()</script>';
 res.send(L("Edit Invoice",body,req.session.user));
}));
app.post("/invoice/edit/:id",(req,res)=>A(req,res,async()=>{
 const key="invoice:"+req.params.id,arr=x=>Array.isArray(x)?x:[x],b=req.body;
 const ds=arr(b.Description??""),ps=arr(b.Product??""),qs=arr(b.Quantity??""),us=arr(b.UnitPrice??"");
 const items=ds.map((d,i)=>({Product:String(ps[i]||"").trim(),Description:String(d||"").trim(),Quantity:Number(qs[i]),UnitPrice:Number(us[i])})).filter(x=>x.Product||x.Description);
 if(!String(b.CustomerName||"").trim()||items.some(x=>!Number.isFinite(x.Quantity)||!Number.isFinite(x.UnitPrice)||x.Quantity<0||x.UnitPrice<0))return res.status(400).send("Invalid customer or invoice line values");
 const total=items.reduce((n,i)=>n+i.Quantity*i.UnitPrice,0);
 if(!Number.isFinite(total)||total>1e9)return res.status(400).send("Invalid total");
 const r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",[key])).rows[0];
 if(!r)return res.status(404).send("Invoice not found");
 const outer=r.payload,v=D(outer);if(String(v.Status).toLowerCase()==="paid"||(await invoicePaymentState(req.params.id,v)).paid>0)return res.status(409).send("Paid invoices cannot be edited");const cents=Math.round((total+Number.EPSILON)*100),subCents=v.GstExclusive===true?cents:Math.round(cents/1.1),gstCents=v.GstExclusive===true?Math.round(subCents/10):cents-subCents,subtotal=subCents/100;
 Object.assign(v,{OrderNumber:String(b.OrderNumber||"").trim(),CustomerName:String(b.CustomerName).trim(),CustomerEmail:String(b.CustomerEmail||"").trim(),CustomerAddress:String(b.CustomerAddress||"").trim(),IssueDate:b.IssueDate||v.IssueDate,Status:String(b.Status||"Draft"),Items:items,Subtotal:subtotal,Gst:gstCents/100,Total:(subCents+gstCents)/100});
 if(outer.Json!=null)outer.Json=J(v);else Object.assign(outer,v);
 await Q("update records set payload=$2,updated_at=now() where record_key=$1 and record_type='invoice'",[key,outer]);
 res.redirect("/invoice/view/"+encodeURIComponent(req.params.id));
}));
function quoteBrochureUrl(value) {
 if(value==null)return "";
 if(typeof value!=="string")return null;
 const text=value.trim();
 if(!text)return "";
 if(!/^https?:\/\//i.test(text))return null;
 try{
  const url=new URL(text);
  return url.username||url.password?null:url.href;
 }catch{return null}
}
function quoteBrochureField(value="") {
 return '<p><label>Brochure link (optional)<br><input name="BrochureUrl" type="url" inputmode="url" placeholder="https://…" value="'+E(value)+'" style="width:100%;box-sizing:border-box"></label></p>';
}

app.get("/quote/edit/:id",(req,res)=>A(req,res,async()=>{
 const key="quote:"+req.params.id,r=(await Q("select payload from records where record_key=$1 and record_type='quote'",[key])).rows[0];
 if(!r)return res.status(404).send("Quote not found");
 const v=D(r.payload),items=Array.isArray(v.Items)?v.Items:[],line=i=>'<div class="line"><input name="Product" placeholder="Product" value="'+E(i.Product||"")+'"><input name="Description" placeholder="Description" value="'+E(i.Description||"")+'"><input name="Quantity" type="number" min="0" step=".01" value="'+E(i.Quantity??1)+'" oninput="calc()"><input name="UnitPrice" type="number" min="0" step=".01" value="'+E(i.UnitPrice??0)+'" oninput="calc()"><button type="button" onclick="this.parentElement.remove();calc()">Remove</button></div>';
 const body='<style>.line{display:grid;grid-template-columns:1fr 2fr 90px 110px auto;gap:8px;margin:8px 0}.line input{min-width:0;box-sizing:border-box;width:100%}@media(max-width:700px){.line{grid-template-columns:1fr 1fr}.line input:nth-child(2){grid-column:span 2}}</style><h1>Edit Quote '+E(v.Number||"")+'</h1><div class=c><form method="post"><p><label>Customer name<br><input name="CustomerName" value="'+E(v.CustomerName||"")+'" required></label></p><p><label>Customer email<br><input name="CustomerEmail" type="email" value="'+E(v.CustomerEmail||"")+'"></label></p><p><label>Customer address<br><input name="CustomerAddress" value="'+E(v.CustomerAddress||"")+'" style="width:90%"></label></p><p><label>Issue date<br><input name="IssueDate" type="date" value="'+E(String(v.IssueDate||"").slice(0,10))+'"></label></p>'+quoteBrochureField(v.BrochureUrl)+'<p><label>Status <select name="Status"><option>Draft</option><option>Sent</option><option>Accepted</option><option>Declined</option></select></label></p><h3>Quote items</h3><div id="lines">'+(items.length?items.map(line).join(""):line({}))+'</div><p><button type="button" onclick="addLine()">+ Add item</button></p><p><b>Total (including GST): $<span id="tot"></span></b></p><button type="submit">Save Quote Changes</button> <a href="/quote/view/'+encodeURIComponent(req.params.id)+'">Cancel</a></form></div><template id="newrow">'+line({})+'</template><script>document.querySelector("[name=Status]").value='+JSON.stringify(String(v.Status||"Draft"))+';function addLine(){lines.insertAdjacentHTML("beforeend",document.getElementById("newrow").innerHTML);calc()}function calc(){let t=0;document.querySelectorAll("#lines .line").forEach(r=>t+=(Number(r.querySelector("[name=Quantity]").value)||0)*(Number(r.querySelector("[name=UnitPrice]").value)||0));document.getElementById("tot").textContent=t.toFixed(2)}calc()</script>';
 res.send(L("Edit Quote",body,req.session.user));
}));
app.post("/quote/edit/:id",(req,res)=>A(req,res,async()=>{
 const key="quote:"+req.params.id,arr=x=>Array.isArray(x)?x:[x],b=req.body;
 const brochureUrl=quoteBrochureUrl(b.BrochureUrl);
 if(brochureUrl===null)return res.status(400).send("Enter a brochure link starting with https:// or http://.");
 const ds=arr(b.Description??""),ps=arr(b.Product??""),qs=arr(b.Quantity??""),us=arr(b.UnitPrice??"");
 const items=ds.map((d,i)=>({Product:String(ps[i]||"").trim(),Description:String(d||"").trim(),Quantity:Number(qs[i]),UnitPrice:Number(us[i])})).filter(x=>x.Product||x.Description);
 if(!String(b.CustomerName||"").trim()||items.some(x=>!Number.isFinite(x.Quantity)||!Number.isFinite(x.UnitPrice)||x.Quantity<0||x.UnitPrice<0))return res.status(400).send("Invalid customer or quote line values");
 const total=items.reduce((n,i)=>n+i.Quantity*i.UnitPrice,0);
 if(!Number.isFinite(total)||total>1e9)return res.status(400).send("Invalid total");
 const r=(await Q("select payload from records where record_key=$1 and record_type='quote'",[key])).rows[0];
 if(!r)return res.status(404).send("Quote not found");
 const outer=r.payload,v=D(outer),subtotal=Math.round(total/1.1*100)/100;
 if(b.BrochureUrl!==undefined)v.BrochureUrl=brochureUrl;
 Object.assign(v,{CustomerName:String(b.CustomerName).trim(),CustomerEmail:String(b.CustomerEmail||"").trim(),CustomerAddress:String(b.CustomerAddress||"").trim(),IssueDate:b.IssueDate||v.IssueDate,Status:String(b.Status||"Draft"),Items:items,Subtotal:subtotal,Gst:Math.round((total-subtotal)*100)/100,Total:Math.round(total*100)/100});
 if(outer.Json!=null)outer.Json=J(v);else Object.assign(outer,v);
 await Q("update records set payload=$2,updated_at=now() where record_key=$1 and record_type='quote'",[key,outer]);
 res.redirect("/quote/view/"+encodeURIComponent(req.params.id));
}));
app.get("/quote/convert",(req,res)=>A(req,res,async()=>{
 const q=String(req.query.q||"").trim();
 const rows=(await Q("select record_key,payload from records where record_type='quote' order by updated_at desc limit 1000")).rows.filter(r=>{const v=D(r.payload);return !q||JSON.stringify(v).toLowerCase().includes(q.toLowerCase())});
 const html=rows.map(r=>{const v=D(r.payload),id=r.record_key.slice(6),num=pick(v,"Number","QuoteNumber","QuoteNo"),customer=pick(v,"CustomerName","ClientName","Customer"),total=pick(v,"Total","GrandTotal");return '<tr><td><a href="/quote/view/'+encodeURIComponent(id)+'">'+E(num)+'</a></td><td>'+E(customer)+'</td><td>'+E(total)+'</td><td><a href="/quote/edit/'+encodeURIComponent(id)+'">Edit Quote</a> &nbsp; <form style="display:inline" method="post" action="/quote/convert/'+encodeURIComponent(id)+'"><button type="submit">Create draft invoice</button></form></td></tr>'}).join("");
 res.send(L("Convert Quote to Invoice",'<h1>Convert Quote to Invoice</h1><p>The original quote is retained. A new draft invoice will be created.</p><div class=c><form method=get><input name=q placeholder="Search quote or customer" value="'+E(q)+'"><button>Search</button></form></div><div class="c scroll"><table><tr><th>Quote</th><th>Customer</th><th>Total</th><th>Action</th></tr>'+ (html||'<tr><td colspan=4>No quotes found in this database.</td></tr>')+'</table></div>',req.session.user));
}));
app.post("/quote/convert/:id",(req,res)=>A(req,res,async()=>{
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  await client.query("select pg_advisory_xact_lock(487211)");
  const key="quote:"+req.params.id;
  const source=(await client.query("select payload from records where record_key=$1",[key])).rows[0];
  if(!source){await client.query("ROLLBACK");return res.status(404).send("Quote not found")}
  const q=D(source.payload);
  const existing=(await client.query("select record_key,payload from records where record_type='invoice'")).rows;
  const previous=existing.find(r=>D(r.payload).SourceQuoteKey===key);
  if(previous){await client.query("ROLLBACK");return res.redirect("/invoice/view/"+encodeURIComponent(previous.record_key.slice(8)))}
  const nums=existing.map(r=>String(D(r.payload).Number||"")).filter(n=>/^21\d{3}$/.test(n)).map(Number);
  const number=String(Math.max(21474,...nums)+1),id=U();
  const items=Array.isArray(q.Items)?q.Items.map(i=>({...i})):[];
  const total=Number(q.Total??q.GrandTotal??items.reduce((a,i)=>a+Number(i.Quantity||0)*Number(i.UnitPrice||0),0));
  if(!Number.isFinite(total)||total<0)throw Error("Invalid quote total");
  const invoice={...q,Number:number,IssueDate:new Date().toISOString(),Status:"Draft",Items:items,Total:total,Subtotal:Number(q.Subtotal??total/1.1),Gst:Number(q.Gst??(total-total/1.1)),SourceQuoteKey:key,SourceQuoteNumber:pick(q,"Number","QuoteNumber","QuoteNo")};
  delete invoice.EmailOpenedUtc;delete invoice.EmailStatus;
  await client.query("insert into records(record_key,record_type,payload) values($1,'invoice',$2)",["invoice:"+id,{Id:id,Key:"invoice:"+id,Type:"invoice",Deleted:false,Json:J(invoice)}]);
  await client.query("COMMIT");
  res.redirect("/invoice/view/"+encodeURIComponent(id));
 }catch(e){await client.query("ROLLBACK").catch(()=>{});console.error("quote conversion",e);res.status(500).send(L("Conversion failed",'<h1>Could not convert quote</h1><p>No invoice was created.</p><a href="/quote/convert">Back</a>',req.session.user))}finally{client.release()}
}));

app.get("/schema/:type",(req,res)=>A(req,res,async()=>{let t=req.params.type.toLowerCase(),rows=(await Q("select payload from records where record_type=$1 limit 50",[t])).rows,counts={};for(const r of rows)for(const k of Object.keys(r.payload||{}))counts[k]=(counts[k]||0)+1;res.json({type:t,sampled:rows.length,fields:Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count}))})}));
const U=()=>require("crypto").randomUUID(),J=v=>JSON.stringify(v),pick=(v,...ks)=>{for(const k of ks)if(v[k]!=null)return v[k];return ""};


const maintToday=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Australia/Adelaide"});
const maintAddMonths=(date,months)=>{const d=new Date(date+"T12:00:00Z");const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10)};
const maintTomorrow=()=>{const d=new Date(maintToday()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
const maintMailReady=()=>Boolean(process.env.SMTP_USER&&process.env.SMTP_PASS);
async function maintEmail(to,subject,body,attachments=[]){
 if(!maintMailReady())throw Error("SMTP email is not configured");
 const transport=nodemailer.createTransport({host:process.env.SMTP_HOST||"smtp.gmail.com",port:Number(process.env.SMTP_PORT||465),secure:Number(process.env.SMTP_PORT||465)===465,connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
 return transport.sendMail({from:process.env.SMTP_FROM||"greenair.controls@gmail.com",to,subject,text:body,attachments});
}
function maintMessage(v,reminder=false){
 return ["Hi "+v.CustomerName+",","",reminder?"A reminder that your regular maintenance service with Greenair is scheduled for tomorrow.":"Your regular maintenance service with Greenair is scheduled.","","Date: "+v.NextDate,"Time: "+(v.Time||"To be confirmed"),"Site: "+(v.Address||""),"Equipment: "+(v.Equipment||""),"Service: "+(v.Description||""),"","Please contact Greenair if you need to change this booking.","","Regards,","Greenair"].join("\r\n");
}
app.get("/maintenance",(req,res)=>A(req,res,async()=>{
 const rows=(await Q("select record_key,payload from records where record_type='maintenance' order by updated_at desc limit 2000")).rows;
 const today=maintToday();
 const cards=rows.map(r=>{const v=D(r.payload),key=encodeURIComponent(r.record_key),overdue=v.Active!==false&&v.NextDate<today;
 return '<div class=c><h3>'+E(v.CustomerName||"Customer")+' · '+E(v.Equipment||"Maintenance")+'</h3><p><b>Next service:</b> '+E(v.NextDate)+' '+E(v.Time||"")+(overdue?' <b style="color:#a22">Overdue</b>':'')+'</p><p>'+E(v.Description||"")+'<br>'+E(v.Address||"")+'</p><small>Every '+E(v.IntervalMonths||12)+' months · '+(v.Active===false?'Paused':'Active')+' · Reminder '+(v.ReminderSentDate===v.NextDate?'sent':"pending")+'</small><p><a href="/maintenance/edit/'+key+'">Edit</a> | <a href="/maintenance/send/'+key+'">Send booking email</a> | <form method=post action="/maintenance/complete/'+key+'" style="display:inline"><button type=submit>Complete & schedule next</button></form></p></div>'}).join("")||'<div class=c>No recurring maintenance schedules yet.</div>';
 res.send(L("Maintenance Schedule",'<h1>Regular Maintenance Schedule</h1><p><a href="/schedule">Job Schedule</a> | <a href="/maintenance/new"><button>+ New Maintenance Plan</button></a></p><div class=c><b>Automatic email reminders:</b> '+(maintMailReady()?'Configured. Reminders send one day before scheduled service.':'Email connection not yet configured. Reminders will not send until SMTP credentials are set.')+'</div>'+cards,req.session.user));
}));
async function maintForm(req,res,editing){
 const key=req.params.key||"",r=editing?(await Q("select payload from records where record_key=$1 and record_type='maintenance'",[key])).rows[0]:null;
 if(editing&&!r)return res.status(404).send("Maintenance plan not found");
 const v=r?D(r.payload):{},cs=(await Q("select record_key,payload from records where record_type='customer' order by updated_at desc limit 2000")).rows;
 const customerAddress=c=>{let x=c.SiteAddress||c.ServiceAddress||c.Address||c.StreetAddress||c.BillingAddress||c.PostalAddress||"";if(x&&typeof x==="object")x=[x.Line1||x.line1||x.Address1||x.street||x.Street,x.Line2||x.line2||x.Address2,x.Suburb||x.suburb||x.City||x.city,x.State||x.state,x.Postcode||x.postcode||x.Zip].filter(Boolean).join(", ");if(!x)x=[c.AddressLine1||c.Street||c.StreetName,c.Suburb||c.City,c.State,c.Postcode||c.PostalCode].filter(Boolean).join(", ");return String(x||"")};
 const opts=cs.map(r=>{const c=D(r.payload);const name=c.Name||c.CustomerName||c.CompanyName||r.record_key;return '<option value="'+E(r.record_key)+'" data-address="'+E(customerAddress(c))+'" '+(v.CustomerKey===r.record_key?'selected':'')+'>'+E(name)+'</option>'}).join("");
 const selected=cs.find(r=>r.record_key===v.CustomerKey);const existingName=selected?(D(selected.payload).Name||D(selected.payload).CustomerName||D(selected.payload).CompanyName||""):"";
 const searchClient='<p><label for="client-search">Search customer name</label><br><input id="client-search" type="search" autocomplete="off" spellcheck="false" placeholder="Start typing a customer name" value="'+E(existingName)+'" style="width:95%;padding:10px;box-sizing:border-box"></p>';
 const filterScript='<script>(function(){var input=document.getElementById("client-search"),sel=document.getElementById("client-select"),address=document.querySelector("input[name=Address]");if(!input||!sel)return;var all=Array.from(sel.options).slice(1).map(function(o){return {key:o.value,name:o.textContent,address:o.dataset.address||""}});var previousCustomer=sel.value;function applyCustomer(){var c=all.find(function(x){return x.key===sel.value});if(!c)return;if(address&&c.key!==previousCustomer){address.value=c.address;previousCustomer=c.key;}input.value=c.name;}function filter(){var q=input.value.trim().toLowerCase(),old=sel.value;sel.options.length=0;sel.add(new Option(q?"Choose matching customer":"Select customer",""));var matches=all.filter(function(o){return o.name.toLowerCase().includes(q)});matches.forEach(function(o){var opt=new Option(o.name,o.key);opt.dataset.address=o.address;sel.add(opt)});if(matches.some(function(o){return o.key===old}))sel.value=old;else if(matches.length===1&&q)sel.value=matches[0].key;else sel.value="";if(sel.value&&sel.value!==previousCustomer)applyCustomer();}input.addEventListener("input",filter);sel.addEventListener("change",applyCustomer);})();</script>';
 const field=(label,name,type="text",required=false)=>'<p><label>'+label+'<br><input style="width:95%;box-sizing:border-box" name="'+name+'" type="'+type+'" value="'+E(v[name]||"")+'" '+(required?'required':'')+'></label></p>';
 const intervals=[1,3,6,12,24].map(n=>'<option value="'+n+'" '+(Number(v.IntervalMonths||12)===n?'selected':'')+'>'+n+' month'+(n===1?'':'s')+'</option>').join("");
 res.send(L("Maintenance Plan",'<h1>'+(editing?'Edit':'New')+' Maintenance Plan</h1><div class=c><form method=post>'+searchClient+'<p><label>Matching customers<br><select id="client-select" name=CustomerKey size=5 style="width:95%;padding:10px"><option value="">Select customer or add new below</option>'+opts+'</select></label></p>'+'<details><summary>Add new customer</summary>'+field("Customer name","NewName")+field("Customer email","NewEmail","email")+field("Phone","NewPhone")+field("Address","NewAddress")+'</details>'+field("Service date","NextDate","date",true)+field("Service time","Time","time")+field("Equipment","Equipment")+field("Site address","Address")+field("Maintenance description","Description")+field("Technician","Technician")+'<p><label>Repeat every <select name=IntervalMonths>'+intervals+'</select></label></p><p><label><input type=checkbox name=Active value=yes '+(v.Active!==false?'checked':'')+'> Active schedule and reminders</label></p><button>Save Maintenance Plan</button> <a href="/maintenance">Cancel</a></form></div>'+filterScript,req.session.user));
}
app.get("/maintenance/new",(req,res)=>A(req,res,()=>maintForm(req,res,false)));
app.get("/maintenance/edit/:key",(req,res)=>A(req,res,()=>maintForm(req,res,true)));
async function maintSave(req,res,editing){
 const b=req.body;let key=b.CustomerKey||"",customer={};
 if(b.NewName&&String(b.NewName).trim()){
  key="customer:"+U();customer={Name:String(b.NewName).trim(),Email:String(b.NewEmail||"").trim(),Phone:String(b.NewPhone||""),Address:String(b.NewAddress||"")};
  await Q("insert into records(record_key,record_type,payload) values($1,'customer',$2)",[key,{Json:J(customer)}]);
 }else if(key){const r=(await Q("select payload from records where record_key=$1 and record_type='customer'",[key])).rows[0];if(!r)return res.status(400).send("Customer not found");customer=D(r.payload)}
 else return res.status(400).send("Select or add a customer");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.NextDate||"")||!Number.isInteger(Number(b.IntervalMonths))||Number(b.IntervalMonths)<1||Number(b.IntervalMonths)>24)return res.status(400).send("Invalid date or repeat interval");
 const recordKey=editing?req.params.key:"maintenance:"+U();
 const old=editing?(await Q("select payload from records where record_key=$1 and record_type='maintenance'",[recordKey])).rows[0]:null;
 if(editing&&!old)return res.status(404).send("Plan not found");
 const previous=old?D(old.payload):{};
 const v={...previous,CustomerKey:key,CustomerName:customer.Name||customer.CustomerName||customer.CompanyName||"",NextDate:b.NextDate,Time:String(b.Time||""),Equipment:String(b.Equipment||""),Address:String(b.Address||([customer.Address,customer.StreetAddress,customer.BillingAddress,customer.PostalAddress].find(Boolean)||"")),Description:String(b.Description||""),Technician:String(b.Technician||""),IntervalMonths:Number(b.IntervalMonths),Active:b.Active==="yes"};
 if(v.NextDate!==previous.NextDate||key!==previous.CustomerKey){v.ReminderSentDate=null;v.ConfirmationSentDate=null}
 if(editing)await Q("update records set payload=$2,updated_at=now() where record_key=$1 and record_type='maintenance'",[recordKey,{Json:J(v)}]);
 else await Q("insert into records(record_key,record_type,payload) values($1,'maintenance',$2)",[recordKey,{Json:J(v)}]);
 res.redirect("/maintenance");
}
app.post("/maintenance/new",(req,res)=>A(req,res,()=>maintSave(req,res,false)));
app.post("/maintenance/edit/:key",(req,res)=>A(req,res,()=>maintSave(req,res,true)));
app.get("/maintenance/send/:key",(req,res)=>A(req,res,async()=>{
 const r=(await Q("select payload from records where record_key=$1 and record_type='maintenance'",[req.params.key])).rows[0];if(!r)return res.sendStatus(404);
 const v=D(r.payload),c=(await Q("select payload from records where record_key=$1 and record_type='customer'",[v.CustomerKey||""])).rows[0],email=String(c?(D(c.payload).Email||D(c.payload).EmailAddress||""):"").trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).send("Customer needs a valid email address");
 res.send(L("Send Maintenance Booking",'<h1>Send maintenance booking</h1><div class=c><p>To: '+E(email)+'</p><pre style="white-space:pre-wrap">'+E(maintMessage(v))+'</pre><form method=post><button '+(!maintMailReady()?'disabled':'')+'>Send booking email</button></form><p>'+(maintMailReady()?'':'Outgoing SMTP email must be configured first.')+'</p></div>',req.session.user));
}));
app.post("/maintenance/send/:key",(req,res)=>A(req,res,async()=>{
 const key=req.params.key,r=(await Q("select payload from records where record_key=$1 and record_type='maintenance'",[key])).rows[0];if(!r)return res.sendStatus(404);
 const v=D(r.payload),c=(await Q("select payload from records where record_key=$1 and record_type='customer'",[v.CustomerKey||""])).rows[0],email=String(c?(D(c.payload).Email||D(c.payload).EmailAddress||""):"").trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).send("Customer email missing");
 try{await maintEmail(email,"Greenair Maintenance Booking - "+v.NextDate,maintMessage(v));v.ConfirmationSentDate=v.NextDate;await Q("update records set payload=$2,updated_at=now() where record_key=$1",[key,{Json:J(v)}]);res.redirect("/maintenance")}
 catch(e){console.error("maintenance email",e.message);res.status(503).send("Email could not be sent. Check SMTP settings.")}
}));
app.post("/maintenance/complete/:key",(req,res)=>A(req,res,async()=>{
 const key=req.params.key,r=(await Q("select payload from records where record_key=$1 and record_type='maintenance'",[key])).rows[0];if(!r)return res.sendStatus(404);
 const v=D(r.payload);v.LastCompletedDate=maintToday();v.NextDate=maintAddMonths(v.NextDate,Number(v.IntervalMonths||12));v.ReminderSentDate=null;v.ConfirmationSentDate=null;
 await Q("update records set payload=$2,updated_at=now() where record_key=$1",[key,{Json:J(v)}]);res.redirect("/maintenance");
}));
async function maintenanceReminderTick(){
 if(!maintMailReady())return;
 const tomorrow=maintTomorrow(),rows=(await Q("select record_key,payload from records where record_type='maintenance'")).rows;
 for(const r of rows){
  const v=D(r.payload);if(v.Active===false||v.NextDate!==tomorrow||v.ReminderSentDate===tomorrow)continue;
  const c=(await Q("select payload from records where record_key=$1 and record_type='customer'",[v.CustomerKey||""])).rows[0];
  const email=String(c?(D(c.payload).Email||D(c.payload).EmailAddress||""):"").trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))continue;
  try{await maintEmail(email,"Reminder: Greenair Maintenance Tomorrow - "+v.NextDate,maintMessage(v,true));v.ReminderSentDate=tomorrow;await Q("update records set payload=$2,updated_at=now() where record_key=$1",[r.record_key,{Json:J(v)}])}
  catch(e){console.error("maintenance reminder failed",r.record_key,e.message)}
 }
}

app.get("/schedule",(req,res)=>A(req,res,async()=>{
 const day=/^\d{4}-\d{2}-\d{2}$/.test(req.query.day||"")?req.query.day:new Date().toLocaleDateString("en-CA",{timeZone:"Australia/Adelaide"});
 const customers=(await Q("select record_key,payload from records where record_type='customer' order by updated_at desc limit 2000")).rows;
 const jobs=(await Q("select record_key,payload from records where record_type='schedule' order by updated_at desc limit 3000")).rows.map(r=>({key:r.record_key,v:D(r.payload)}));
 const opts=customers.map(r=>{const v=D(r.payload);return '<option value="'+E(r.record_key)+'">'+E(v.Name||v.CustomerName||v.CompanyName||r.record_key)+'</option>'}).join("");
 const visible=jobs.filter(j=>j.v.Date===day).sort((a,b)=>(a.v.Start||"").localeCompare(b.v.Start||""));
 const cards=visible.map(j=>{const v=j.v;return '<div class=c><b>'+E(v.Start||"")+" - "+E(v.End||"")+'</b> '+E(v.CustomerName||"")+'<p>'+E(v.Description||"")+'</p><small>'+E(v.Address||"")+' | '+E(v.Technician||"")+' | '+E(v.Status||"Scheduled")+'</small><p><a href="/schedule/edit/'+encodeURIComponent(j.key)+'">Edit booking</a> | <a href="/schedule/email/'+encodeURIComponent(j.key)+'">Email booking</a></p></div>'}).join("")||'<div class=c>No bookings for this day.</div>';
 const body='<h1>Job Schedule</h1><div class=c><form method=get action="/schedule"><label>View date <input type=date name=day value="'+E(day)+'"></label> <button>View</button></form><p><a href="/schedule/new?day='+encodeURIComponent(day)+'">+ Add Booking</a> | <a href="/schedule/week?day='+encodeURIComponent(day)+'">Week View</a></p></div>'+cards;
 res.send(L("Job Schedule",body,req.session.user));
}));
app.get("/schedule/email/:key",(req,res)=>A(req,res,async()=>{
 const row=(await Q("select payload from records where record_key=$1 and record_type='schedule'",[req.params.key])).rows[0];
 if(!row)return res.status(404).send("Booking not found");
 const v=D(row.payload);
 const customer=(await Q("select payload from records where record_key=$1 and record_type='customer'",[v.CustomerKey||""])).rows[0];
 const c=customer?D(customer.payload):{};
 const email=String(c.Email||c.EmailAddress||"").trim();
 const name=v.CustomerName||c.Name||"Customer";
 if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).send(L("Customer email needed",'<div class=c><h2>Customer email required</h2><p>Add a valid email address to this customer before sending the booking.</p><a href="/schedule">Back to Schedule</a></div>',req.session.user));
 const subject="Greenair Booking Confirmation - "+(v.Date||"");
 const body=["Hi "+name+",","","This is confirmation of your booking with Greenair.","","Date: "+(v.Date||""),"Time: "+(v.Start||"")+" to "+(v.End||""),"Address: "+(v.Address||c.Address||""),"Work: "+(v.Description||""),"Technician: "+(v.Technician||""),"","Please contact us if you need to change this booking.","","Regards,","Greenair"].join("\r\n");
 res.set("Cache-Control","no-store").send(L("Email Booking",'<h1>Email Booking</h1><div class=c><p><b>To:</b> '+E(email)+'</p><p><b>Subject:</b> '+E(subject)+'</p><pre style="white-space:pre-wrap;font-family:inherit">'+E(body)+'</pre><form method=post><button '+(maintMailReady()?'':'disabled')+'>Send Email to Client</button></form><p>'+(maintMailReady()?'Press Send to email directly from Greenair.':'Outgoing Greenair email is not configured.')+'</p><a href="/schedule?day='+encodeURIComponent(v.Date||"")+'">Back to Schedule</a></div>',req.session.user));
}));
app.post("/schedule/email/:key",(req,res)=>A(req,res,async()=>{
 const row=(await Q("select payload from records where record_key=$1 and record_type='schedule'",[req.params.key])).rows[0];
 if(!row)return res.status(404).send("Booking not found");
 const v=D(row.payload),customer=(await Q("select payload from records where record_key=$1 and record_type='customer'",[v.CustomerKey||""])).rows[0],c=customer?D(customer.payload):{};
 const email=String(c.Email||c.EmailAddress||"").trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).send("Customer email address missing");
 const body=["Hi "+(v.CustomerName||c.Name||"Customer")+",","","This is confirmation of your booking with Greenair.","","Date: "+(v.Date||""),"Time: "+(v.Start||"")+" to "+(v.End||""),"Address: "+(v.Address||c.Address||""),"Work: "+(v.Description||""),"Technician: "+(v.Technician||""),"","Please contact us if you need to change this booking.","","Regards,","Greenair"].join("\r\n");
 try{
   await maintEmail(email,"Greenair Booking Confirmation - "+(v.Date||""),body);
   v.EmailSentAt=new Date().toISOString();v.EmailSentTo=email;
   await Q("update records set payload=$2,updated_at=now() where record_key=$1 and record_type='schedule'",[req.params.key,{Json:J(v)}]);
   res.send(L("Booking Email Sent",'<h1>Booking email sent</h1><div class=c><p>Confirmation sent to '+E(email)+'.</p><a href="/schedule?day='+encodeURIComponent(v.Date||"")+'">Back to Schedule</a></div>',req.session.user));
 }catch(e){console.error("schedule email",e.message);res.status(503).send(L("Booking Email Failed",'<h1>Booking saved, email not sent</h1><div class=c><p>Please check the Greenair Gmail SMTP settings, then retry.</p><a href="/schedule/email/'+encodeURIComponent(req.params.key)+'">Retry sending booking email</a></div>',req.session.user));}
}));
async function scheduleForm(req,res,editing){
 const key=req.params.key||"",row=editing?(await Q("select payload from records where record_key=$1 and record_type='schedule'",[key])).rows[0]:null;
 if(editing&&!row)return res.status(404).send("Booking not found");
 const v=row?D(row.payload):{},day=v.Date||(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day||"")?req.query.day:new Date().toLocaleDateString("en-CA",{timeZone:"Australia/Adelaide"}));
 const cs=(await Q("select record_key,payload from records where record_type='customer' order by updated_at desc limit 2000")).rows;
 const opts=cs.map(r=>{const c=D(r.payload);return '<option value="'+E(r.record_key)+'" data-address="'+E(c.Address||c.JobAddress||"")+'" '+(v.CustomerKey===r.record_key?"selected":"")+'>'+E(c.Name||c.CustomerName||c.CompanyName||r.record_key)+'</option>'}).join("");
 const input=(label,name,type="text",required=false)=>'<label style="display:block;margin:12px 0">'+label+'<input style="display:block;width:100%;box-sizing:border-box" type="'+type+'" name="'+name+'" value="'+E(v[name]||"")+'" '+(required?"required":"")+'></label>';
 const body='<h1>'+(editing?"Edit Booking":"New Booking")+'</h1><div class=c><form method=post><label for=bookingCustomerSearch>Search customer by name</label><input id=bookingCustomerSearch type=search placeholder="Type customer name" autocomplete=off style="display:block;width:100%;box-sizing:border-box;margin:6px 0 12px"><label>Existing Customer<select id=bookingCustomerSelect name=CustomerKey style="display:block;width:100%;padding:12px"><option value="">Choose existing or add new below</option>'+opts+'</select></label><details><summary>Add new customer</summary>'+input("Customer name","NewName")+input("Phone","NewPhone")+input("Email","NewEmail","email")+input("Address","NewAddress")+'</details>'+input("Date","Date","date",true).replace('value=""','value="'+E(day)+'"')+input("Start","Start","time",true)+input("Finish","End","time",true)+input("Job description","Description")+input("Job address","Address")+input("Technician","Technician")+'<label>Status <select name=Status>'+["Scheduled","In Progress","Completed","Cancelled"].map(x=>'<option '+(v.Status===x?"selected":"")+'>'+x+'</option>').join("")+'</select></label><p><label><input type=checkbox name=EmailClient value=yes> Email booking confirmation to client after saving</label></p><p><button>Save Booking</button> <a href="/schedule?day='+encodeURIComponent(day)+'">Cancel</a></p></form></div><script>(function(){const q=document.getElementById("bookingCustomerSearch"),s=document.getElementById("bookingCustomerSelect"),all=Array.from(s.options),address=s.form.elements.Address;let last="";q.addEventListener("input",function(){const term=q.value.trim().toLowerCase(),selected=s.value;s.replaceChildren(...all.filter((o,i)=>i===0||o.value===selected||o.text.toLowerCase().includes(term)));s.value=selected;});s.addEventListener("change",function(){const o=s.selectedOptions[0],next=o?o.dataset.address||"":"";if(address&&(!address.value||address.value===last)){address.value=next;}last=next;});})();</script>';
 res.send(L("Job Booking",body,req.session.user));
}
app.get("/schedule/new",(req,res)=>A(req,res,()=>scheduleForm(req,res,false)));
app.get("/schedule/edit/:key",(req,res)=>A(req,res,()=>scheduleForm(req,res,true)));
async function saveSchedule(req,res,editing){
 const b=req.body;let key=b.CustomerKey||"",name="";
 if(b.NewName&&b.NewName.trim()){
   const id=U();key="customer:"+id;name=b.NewName.trim();
   const c={Name:name,Phone:b.NewPhone||"",Email:b.NewEmail||"",Address:b.NewAddress||""};
   await Q("insert into records(record_key,record_type,payload) values($1,'customer',$2)",[key,{Id:id,Key:key,Type:"customer",Deleted:false,Json:J(c)}]);
 }else if(key){
   const row=(await Q("select payload from records where record_key=$1 and record_type='customer'",[key])).rows[0];
   if(!row)return res.status(400).send("Customer not found");
   const c=D(row.payload);name=c.Name||c.CustomerName||c.CompanyName||"";
 }else return res.status(400).send("Select an existing customer or enter a new customer name");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.Date||"")||!/^\d{2}:\d{2}$/.test(b.Start||"")||!/^\d{2}:\d{2}$/.test(b.End||""))return res.status(400).send("Invalid booking date or time");
 const id=editing?req.params.key:"schedule:"+U();
 const v={CustomerKey:key,CustomerName:name,Date:b.Date,Start:b.Start,End:b.End,Description:b.Description||"",Address:b.Address||b.NewAddress||"",Technician:b.Technician||"",Status:["Scheduled","In Progress","Completed","Cancelled"].includes(b.Status)?b.Status:"Scheduled"};
 if(editing){
   const found=await Q("update records set payload=$2,updated_at=now() where record_key=$1 and record_type='schedule'",[id,{Json:J(v)}]);
   if(!found.rowCount)return res.status(404).send("Booking not found");
 }else await Q("insert into records(record_key,record_type,payload) values($1,'schedule',$2)",[id,{Json:J(v)}]);
 if(b.EmailClient==="yes")return res.redirect(303,"/schedule/email/"+encodeURIComponent(id));
 res.redirect("/schedule?day="+encodeURIComponent(v.Date));
}
app.post("/schedule/new",(req,res)=>A(req,res,()=>saveSchedule(req,res,false)));
app.post("/schedule/edit/:key",(req,res)=>A(req,res,()=>saveSchedule(req,res,true)));

const scheduleRecipient="greenair.controls@gmail.com";
function adelaideParts(){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Australia/Adelaide",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
 const p=Object.fromEntries(parts.filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
 return {date:p.year+"-"+p.month+"-"+p.day,hour:Number(p.hour),minute:Number(p.minute)};
}
function scheduleWeekDates(day){
 const base=new Date(day+"T12:00:00Z");if(Number.isNaN(base.getTime()))throw Error("Invalid date");
 base.setUTCDate(base.getUTCDate()-((base.getUTCDay()+6)%7));
 return Array.from({length:7},(_,i)=>{const d=new Date(base);d.setUTCDate(base.getUTCDate()+i);return d.toISOString().slice(0,10)});
}
async function weeklyJobs(day){
 const days=scheduleWeekDates(day),rows=(await Q("select payload from records where record_type='schedule'")).rows;
 const jobs=rows.map(r=>D(r.payload)).filter(j=>days.includes(j.Date)).sort((a,b)=>(a.Date||"").localeCompare(b.Date||"")||(a.Start||"").localeCompare(b.Start||""));
 return {days,jobs};
}
function pdfWeeklySchedule(report){
 return new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:"A4",margin:44,info:{Title:"Greenair Weekly Job Schedule",Author:"Greenair"}});
  const buffers=[];doc.on("data",c=>buffers.push(c));doc.on("error",reject);doc.on("end",()=>resolve(Buffer.concat(buffers)));
  const L=doc.page.width-88;
  function heading(){
   doc.font("Helvetica-Bold").fontSize(19).fillColor("#145633").text("GREENAIR",44,39);
   doc.font("Helvetica").fontSize(10).fillColor("#444444").text("Weekly Job Schedule",44,66);
   doc.fontSize(9).text(report.days[0]+" to "+report.days[6],44,83);
   doc.moveTo(44,103).lineTo(44+L,103).strokeColor("#b5c7bc").stroke();
   doc.y=116;
  }
  function room(n){if(doc.y+n>doc.page.height-60){doc.addPage();heading()}}
  heading();
  for(const day of report.days){
   room(48);
   doc.moveDown(.6).font("Helvetica-Bold").fontSize(12).fillColor("#145633").text(new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long"}).format(new Date(day+"T12:00:00Z")),{continued:false});
   const jobs=report.jobs.filter(j=>j.Date===day);
   if(!jobs.length){doc.font("Helvetica").fontSize(9).fillColor("#777777").text("No bookings", {indent:12});doc.moveDown(.35);continue}
   for(const j of jobs){
    room(95);
    const line=[j.Start||"",j.End?"- "+j.End:"",j.CustomerName||"Client"].filter(Boolean).join(" ");
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#1f2d24").text(line,{indent:11});
    doc.font("Helvetica").fontSize(9).fillColor("#333333");
    if(j.Address)doc.text("Site: "+String(j.Address),{indent:11});
    if(j.Description)doc.text("Work: "+String(j.Description),{indent:11});
    if(j.Technician)doc.text("Technician: "+String(j.Technician),{indent:11});
    if(j.Status)doc.text("Status: "+String(j.Status),{indent:11});
    doc.moveDown(.45);
   }
  }
  doc.end();
 });
}
app.get("/schedule/week.pdf",(req,res)=>A(req,res,async()=>{
 try{
  const day=/^\d{4}-\d{2}-\d{2}$/.test(req.query.day||"")?req.query.day:adelaideParts().date;
  const report=await weeklyJobs(day),pdf=await pdfWeeklySchedule(report);
  res.set("Content-Type","application/pdf");
  res.set("Content-Disposition",'attachment; filename="Greenair-Weekly-Schedule-'+report.days[0]+'.pdf"');
  res.send(pdf);
 }catch(e){console.error("weekly schedule pdf",e);res.status(500).send("Unable to create weekly schedule PDF")}
}));
async function dailySchedulePdfTick(){
 const now=adelaideParts();
 if(now.hour!==7||now.minute>15||!maintMailReady())return;
 const id="automation:weekly-pdf:"+now.date;
 const report=await weeklyJobs(now.date);
 // Claim this day's send to prevent duplicate emails on overlapping ticks.
 const claim=await Q("insert into records(record_key,record_type,payload) values($1,'automation',$2) on conflict (record_key) do nothing",[id,{Json:J({Date:now.date,Status:"sending"})}]);
 if(!claim.rowCount)return;
 try{
  const pdf=await pdfWeeklySchedule(report);
  await maintEmail(scheduleRecipient,"Greenair Weekly Schedule - "+report.days[0]+" to "+report.days[6],"Good morning,\r\n\r\nAttached is the Greenair job schedule for this week ("+report.days[0]+" to "+report.days[6]+").\r\n\r\n"+report.jobs.length+" bookings are listed.\r\n\r\nRegards,\r\nGreenair",[{filename:"Greenair-Weekly-Schedule-"+report.days[0]+".pdf",content:pdf,contentType:"application/pdf"}]);
  await Q("update records set payload=$2,updated_at=now() where record_key=$1",[id,{Json:J({Date:now.date,Status:"sent",Count:report.jobs.length})}]);
 }catch(e){console.error("daily schedule PDF email failed",e.message);await Q("delete from records where record_key=$1",[id]);}
}

app.get("/schedule/week",(req,res)=>A(req,res,async()=>{
 const base=/^\d{4}-\d{2}-\d{2}$/.test(req.query.day||"")?req.query.day:new Date().toLocaleDateString("en-CA",{timeZone:"Australia/Adelaide"});
 const start=new Date(base+"T00:00:00Z");start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
 const days=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)});
 const jobs=(await Q("select payload from records where record_type='schedule' order by updated_at desc limit 3000")).rows.map(r=>D(r.payload));
 const body='<h1>Weekly Schedule</h1><p><a href="/schedule?day='+base+'">Day View</a> | <a href="/schedule/new?day='+base+'">+ Add Booking</a> | <a href="/schedule/week.pdf?day='+base+'">Download Weekly PDF</a></p><p>Daily 7:00 am email to greenair.controls@gmail.com (Adelaide time).</p>'+days.map(day=>'<div class=c><h3><a href="/schedule?day='+day+'">'+day+'</a></h3>'+jobs.filter(v=>v.Date===day).sort((a,b)=>(a.Start||"").localeCompare(b.Start||"")).map(v=>'<p><b>'+E(v.Start)+' '+E(v.CustomerName)+'</b> '+E(v.Description)+'</p>').join("")+'</div>').join("");
 res.send(L("Weekly Schedule",body,req.session.user));
}));

app.get("/customer/import",(req,res)=>A(req,res,()=>res.sendFile(require("path").join(__dirname,"contact-import.html"))));
app.get("/contact-import.js",(req,res)=>A(req,res,()=>res.sendFile(require("path").join(__dirname,"contact-import.js"))));
app.post("/api/customer/import",(req,res)=>A(req,res,async()=>{try{const contacts=req.body.contacts;if(!Array.isArray(contacts)||contacts.length>250)return res.status(400).json({error:"Select up to 250 contacts."});const existing=(await Q("select payload from records where record_type='customer'")).rows.map(r=>D(r.payload));const norm=x=>String(x||"").trim().toLowerCase(),digits=x=>String(x||"").replace(/\D/g,"");let added=0,skipped=0;for(const c of contacts){const Name=String(c.Name||"").trim().slice(0,200),Phone=String(c.Phone||"").trim().slice(0,80),Email=String(c.Email||"").trim().slice(0,200),Address=String(c.Address||"").trim().slice(0,500);if(!Name){skipped++;continue}const duplicate=existing.some(v=>(Email&&norm(v.Email)===norm(Email))||(Phone&&digits(Phone).length>=7&&digits(v.Phone)===digits(Phone))||(norm(v.Name)===norm(Name)&&!Phone&&!Email));if(duplicate){skipped++;continue}const id=U(),v={Name,Phone,Email,Address};await Q("insert into records(record_key,record_type,payload) values($1,'customer',$2)",["customer:"+id,{Id:id,Key:"customer:"+id,Type:"customer",Deleted:false,Json:J(v)}]);existing.push(v);added++}res.json({added,skipped})}catch(e){console.error("contact import",e.message);res.status(500).json({error:"Could not import contacts."})}}));

app.get("/customer/new",(req,res)=>A(req,res,()=>res.send(L("New Customer",`<h1>New Customer</h1><div class=c><form method=post><p><input name=Name placeholder="Customer / Company name" required></p><p><input name=Phone placeholder="Phone"></p><p><input name=Email type=email placeholder="Email"></p><p><input name=Address placeholder="Address"></p><button>Create Customer</button></form></div>`,req.session.user))));
app.post("/customer/new",(req,res)=>A(req,res,async()=>{let id=U(),v={Name:req.body.Name||"",Phone:req.body.Phone||"",Email:req.body.Email||"",Address:req.body.Address||""};await Q("insert into records(record_key,record_type,payload) values($1,'customer',$2)",["customer:"+id,{Id:id,Key:"customer:"+id,Type:"customer",Deleted:false,Json:J(v)}]);res.redirect("/r/customer")}));
app.get("/invoice/new",(req,res)=>A(req,res,async()=>{let invs=(await Q("select payload from records where record_type='invoice'")).rows.map(r=>D(r.payload)),nums=invs.map(v=>String(v.Number||"").trim()).filter(x=>/^21\d{3}$/.test(x)).map(Number),nextNo=Math.max(21474,...nums)+1,cs=(await Q("select record_key,payload from records where record_type='customer' limit 1000")).rows.map(r=>({key:r.record_key,v:D(r.payload)})),ps=(await Q("select payload from records where record_type='product' limit 2000")).rows.map(r=>D(r.payload));let opts=cs.map(x=>{let v=x.v,name=pick(v,"Name","CustomerName","CompanyName","DisplayName","ContactName")||x.key,phone=pick(v,"Phone","PhoneNumber","Mobile","MobileNumber","Telephone"),email=pick(v,"Email","EmailAddress"),address=pick(v,"Address","StreetAddress","BillingAddress");if(address&&typeof address==="object")address=[address.Line1,address.Line2,address.Suburb,address.State,address.Postcode].filter(Boolean).join(", ");return `<option value="${E(x.key)}" data-phone="${E(phone)}" data-email="${E(email)}" data-address="${E(address)}">${E(name)}</option>`}).join(""),products=ps.map(p=>({n:pick(p,"Name","ProductName","Description","Item"),d:pick(p,"Description","Name","ProductName"),price:Number(pick(p,"Price","SellPrice","UnitPrice","Rate")||0)})).filter(p=>p.n).sort((a,b)=>String(a.n).localeCompare(String(b.n)));let po=products.map(p=>`<option value="${E(p.n)}" data-desc="${E(p.d)}" data-price="${p.price}">${E(p.n)}${p.price?" - $"+p.price.toFixed(2):""}</option>`).join("");res.send(L("New Invoice",`<style>.line{display:grid;grid-template-columns:2fr 3fr .7fr 1fr auto;gap:7px;margin:8px 0}.line input,.line select{width:100%;box-sizing:border-box}@media(max-width:700px){.line{grid-template-columns:1fr}.line button{width:100%}}</style><h1>New Invoice</h1><div class=c><form method=post id=inv><p><label for=clientSearch><b>Search Client</b></label><br><input id=clientSearch type=search placeholder="Search client name, company, phone or email" autocomplete=off style="width:100%;box-sizing:border-box" oninput="filterClients()"></p><p><label>Customer<br><select id=customerSelect name=customerKey required style="padding:10px;width:100%" onchange="showClient()"><option value="">Select a client</option>${opts}</select></label></p><div id=clientDetails role=status aria-live=polite style="padding:10px;background:#f3f6f4;border-radius:7px;margin-bottom:14px">Select a client to see their details.</div><p><a href="/customer/new">+ Add New Client</a></p><p><label>Invoice Number<br><input name=Number value="${E(String(nextNo))}" readonly></label></p><p><label>Order Number / Customer PO (optional)<br><input name=OrderNumber maxlength=100 placeholder="e.g. PO-12345" style="width:90%"></label></p><p><input name=IssueDate type=date></p><div id=lines></div><p><button type=button onclick="addLine()">+ ADD EXTRA LINE</button></p><p>Subtotal (excl. GST): $<span id=sub>0.00</span><br>GST (10%): $<span id=tax>0.00</span><br><b>Total (incl. GST): $<span id=tot>0.00</span></b></p><p><select name=Status><option>Draft</option><option>Sent</option><option>Paid</option></select></p><button>Create Invoice</button></form></div><template id=row><div class=line><input name=Product list="product-options" placeholder="Type to search products..." autocomplete=off oninput="prod(this)" onchange="prod(this)"><datalist id=product-options>${po}</datalist><input name=Description placeholder="Description / extra details"><input name=Quantity type=number step=.01 min=0 value=1 oninput=calc()><input name=UnitPrice type=number step=.01 min=0 placeholder="Rate (excl. GST)" oninput=calc()><button type=button onclick="this.parentElement.remove();calc()">Remove</button></div></template><script>function addLine(){lines.append(row.content.cloneNode(true));calc()}function prod(s){let r=s.closest(".line"),o=Array.from(document.querySelectorAll("#product-options option")).find(x=>x.value.toLowerCase()===s.value.trim().toLowerCase());if(o){r.querySelector("[name=Description]").value=o.dataset.desc||o.value;r.querySelector("[name=UnitPrice]").value=o.dataset.price||0}calc()}function calc(){let t=0;document.querySelectorAll(".line").forEach(r=>t+=(+r.querySelector("[name=Quantity]").value||0)*(+r.querySelector("[name=UnitPrice]").value||0));const cents=Math.round((t+Number.EPSILON)*100),gst=Math.round(cents/10);document.getElementById("sub").textContent=(cents/100).toFixed(2);document.getElementById("tax").textContent=(gst/100).toFixed(2);tot.textContent=((cents+gst)/100).toFixed(2)}function filterClients(){const q=document.getElementById("clientSearch").value.trim().toLowerCase(),sel=document.getElementById("customerSelect");let count=0;for(const o of Array.from(sel.options)){if(!o.value)continue;const match=!q||[o.textContent,o.dataset.phone,o.dataset.email,o.dataset.address].some(v=>(v||"").toLowerCase().includes(q));o.hidden=!match;o.disabled=!match;if(match)count++}if(sel.selectedOptions[0]?.disabled)sel.value="";showClient();document.getElementById("clientDetails").textContent=count?sel.value?document.getElementById("clientDetails").textContent:count+" matching client(s). Select a client above.":"No matching clients. Use Add New Client."}function showClient(){const o=document.getElementById("customerSelect").selectedOptions[0],box=document.getElementById("clientDetails");if(!o||!o.value){box.textContent="Select a client to see their details.";return}box.textContent=[o.textContent,o.dataset.phone,o.dataset.email,o.dataset.address].filter(Boolean).join(" | ")}addLine()</script>`,req.session.user))}));
app.post("/invoice/new",(req,res)=>A(req,res,async()=>{let c=(await Q("select payload from records where record_key=$1",[req.body.customerKey])).rows[0],cv=c?D(c.payload):{},id=U(),arr=x=>Array.isArray(x)?x:[x],ds=arr(req.body.Description||""),qs=arr(req.body.Quantity||1),us=arr(req.body.UnitPrice||0),pn=arr(req.body.Product||""),items=ds.map((d,i)=>({Product:pn[i]||"",Description:d||"",Quantity:Number(qs[i]||1),UnitPrice:Number(us[i]||0)})).filter(x=>x.Description||x.Product),total=items.reduce((a,x)=>a+x.Quantity*x.UnitPrice,0),v={Number:req.body.Number||"",OrderNumber:String(req.body.OrderNumber||"").trim().slice(0,100),CustomerKey:req.body.customerKey,CustomerName:pick(cv,"Name","CustomerName","CompanyName"),CustomerAddress:pick(cv,"Address","StreetAddress","BillingAddress"),CustomerEmail:pick(cv,"Email","EmailAddress"),IssueDate:req.body.IssueDate||new Date().toISOString(),Items:items,GstExclusive:true,Subtotal:Math.round((total+Number.EPSILON)*100)/100,Gst:Math.round(Math.round((total+Number.EPSILON)*100)/10)/100,Total:(Math.round((total+Number.EPSILON)*100)+Math.round(Math.round((total+Number.EPSILON)*100)/10))/100,Status:req.body.Status||"Draft"};await Q("insert into records(record_key,record_type,payload) values($1,'invoice',$2)",["invoice:"+id,{Id:id,Key:"invoice:"+id,Type:"invoice",Deleted:false,Json:J(v)}]);res.redirect("/invoice/view/"+id)}));
app.get("/quote/new",(req,res)=>A(req,res,async()=>{let invs=(await Q("select payload from records where record_type='quote'")).rows.map(r=>D(r.payload)),nums=invs.map(v=>String(v.Number||"").trim()).filter(x=>/^Q\d+$/i.test(x)).map(x=>Number(x.replace(/^Q/i,""))),nextNo=Math.max(0,...nums)+1,cs=(await Q("select record_key,payload from records where record_type='customer'")).rows.map(r=>({key:r.record_key,v:D(r.payload)})),ps=(await Q("select payload from records where record_type='product' limit 2000")).rows.map(r=>D(r.payload));let opts=cs.map(x=>`<option value="${E(x.key)}">${E(pick(x.v,"Name","CustomerName","CompanyName","DisplayName","ContactName")||x.key)}</option>`).join(""),products=ps.map(p=>({n:pick(p,"Name","ProductName","Description","Item"),d:pick(p,"Description","Name","ProductName"),price:Number(pick(p,"Price","SellPrice","UnitPrice","Rate")||0)})).filter(p=>p.n).sort((a,b)=>String(a.n).localeCompare(String(b.n)));let po=products.map(p=>`<option value="${E(p.n)}" data-desc="${E(p.d)}" data-price="${p.price}">${E(p.n)}${p.price?" - $"+p.price.toFixed(2):""}</option>`).join("");res.send(L("New Quote",`<style>.line{display:grid;grid-template-columns:2fr 3fr .7fr 1fr auto;gap:7px;margin:8px 0}.line input,.line select{width:100%;box-sizing:border-box}@media(max-width:700px){.line{grid-template-columns:1fr}.line button{width:100%}}</style><h1>New Quote</h1><div class=c><form method=post id=inv><p><label for="quote-customer-search">Search customer name</label><br>
<input id="quote-customer-search" type="search" placeholder="Start typing a customer name" autocomplete="off" style="width:100%;box-sizing:border-box"></p>
<p><label for="quote-customer">Customer</label><br>
<select id="quote-customer" name=customerKey required style="padding:10px;width:100%">
<option value="">Select a client</option>${opts}</select>
<span id="quote-customer-results" role="status"></span></p><p><label>Quote Number<br><input name=Number value="${E("Q"+String(nextNo).padStart(5,"0"))}" readonly></label></p><p><input name=IssueDate type=date></p>${quoteBrochureField()}<div id=lines></div><p><button type=button onclick="addLine()">+ ADD EXTRA LINE</button></p><p><b>Total: $<span id=tot>0.00</span></b></p><p><select name=Status><option>Draft</option><option>Sent</option><option>Paid</option></select></p><button>Create Quote</button></form></div><template id=row><div class=line><input name=Product list="product-options" placeholder="Type to search products..." autocomplete=off oninput="prod(this)" onchange="prod(this)"><datalist id=product-options>${po}</datalist><input name=Description placeholder="Description / extra details"><input name=Quantity type=number step=.01 min=0 value=1 oninput=calc()><input name=UnitPrice type=number step=.01 min=0 placeholder="Rate" oninput=calc()><button type=button onclick="this.parentElement.remove();calc()">Remove</button></div></template><script>function addLine(){lines.append(row.content.cloneNode(true));calc()}function prod(s){let r=s.closest(".line"),o=Array.from(document.querySelectorAll("#product-options option")).find(x=>x.value.toLowerCase()===s.value.trim().toLowerCase());if(o){r.querySelector("[name=Description]").value=o.dataset.desc||o.value;r.querySelector("[name=UnitPrice]").value=o.dataset.price||0}calc()}function calc(){let t=0;document.querySelectorAll(".line").forEach(r=>t+=(+r.querySelector("[name=Quantity]").value||0)*(+r.querySelector("[name=UnitPrice]").value||0));tot.textContent=t.toFixed(2)}addLine()
const quoteCustomerSearch = document.getElementById("quote-customer-search");
const quoteCustomer = document.getElementById("quote-customer");
const quoteCustomerResults = document.getElementById("quote-customer-results");
const [quoteCustomerPlaceholder, ...quoteCustomerOptions] = quoteCustomer.options;

quoteCustomerSearch.addEventListener("input", () => {
  const query = quoteCustomerSearch.value.trim().toLowerCase();
  const selected = quoteCustomer.value;
  const matches = quoteCustomerOptions.filter(option => option.textContent.toLowerCase().includes(query));
  quoteCustomerPlaceholder.textContent = matches.length ? "Select a client" : "No matching clients";
  quoteCustomer.replaceChildren(quoteCustomerPlaceholder, ...matches);
  quoteCustomer.value = matches.some(option => option.value === selected) ? selected : "";
  quoteCustomerResults.textContent = query
    ? matches.length + (matches.length === 1 ? " matching client" : " matching clients")
    : "";
});
</script>`,req.session.user))}));
app.post("/quote/new",(req,res)=>A(req,res,async()=>{
 const brochureUrl=quoteBrochureUrl(req.body.BrochureUrl);
 if(brochureUrl===null)return res.status(400).send("Enter a brochure link starting with https:// or http://.");
 let c=(await Q("select payload from records where record_key=$1",[req.body.customerKey])).rows[0],cv=c?D(c.payload):{},id=U(),arr=x=>Array.isArray(x)?x:[x],ds=arr(req.body.Description||""),qs=arr(req.body.Quantity||1),us=arr(req.body.UnitPrice||0),pn=arr(req.body.Product||""),items=ds.map((d,i)=>({Product:pn[i]||"",Description:d||"",Quantity:Number(qs[i]||1),UnitPrice:Number(us[i]||0)})).filter(x=>x.Description||x.Product),total=items.reduce((a,x)=>a+x.Quantity*x.UnitPrice,0),v={Number:req.body.Number||"",BrochureUrl:brochureUrl,CustomerKey:req.body.customerKey,CustomerName:pick(cv,"Name","CustomerName","CompanyName","DisplayName","ContactName"),CustomerAddress:pick(cv,"Address","StreetAddress","BillingAddress"),CustomerEmail:pick(cv,"Email","EmailAddress"),IssueDate:req.body.IssueDate||new Date().toISOString(),Items:items,Subtotal:total/1.1,Gst:total-total/1.1,Total:total,Status:req.body.Status||"Draft"};await Q("insert into records(record_key,record_type,payload) values($1,'quote',$2)",["quote:"+id,{Id:id,Key:"quote:"+id,Type:"quote",Deleted:false,Json:J(v)}]);res.redirect("/quote/view/"+id)}));
app.get("/quote/view/:id",(req,res)=>A(req,res,async()=>{const r=(await Q("select payload from records where record_key=$1 and record_type=$2",["quote:"+req.params.id,"quote"])).rows[0];if(!r)return res.status(404).send("Quote not found");renderGreenairInvoice(res,D(r.payload),req.params.id,req.session.user,"quote");}));

app.get("/edit/:type/:id",(req,res)=>A(req,res,async()=>{if(req.params.type==="invoice")return res.redirect("/invoice/edit/"+encodeURIComponent(req.params.id));let key=req.params.type+":"+req.params.id,r=(await Q("select payload from records where record_key=$1",[key])).rows[0];if(!r)return res.status(404).send("Not found");let v=D(r.payload),fields=req.params.type==="customer"?["Name","Phone","Email","Address"]:req.params.type==="invoice"?["Number","OrderNumber","CustomerName","IssueDate","Total","Status"]:["Number","CustomerName","IssueDate","Total","Status"];res.send(L("Edit",`<h1>Edit ${E(req.params.type)}</h1><div class=c><form method=post>${fields.map(k=>`<p><label>${E(k)}<br><input name="${E(k)}" value="${E(pick(v,k))}" style="width:90%"></label></p>`).join("")}<button>Save Changes</button></form></div>`,req.session.user))}));
app.post("/edit/:type/:id",(req,res)=>A(req,res,async()=>{if(req.params.type==="invoice")return res.status(405).send("Use invoice editor");let key=req.params.type+":"+req.params.id,r=(await Q("select payload from records where record_key=$1",[key])).rows[0];if(!r)return res.status(404).send("Not found");let outer=r.payload||{},v=D(outer);for(const[k,val]of Object.entries(req.body))v[k]=k==="Total"?Number(val||0):val;outer.Json!=null?outer.Json=J(v):outer=v;await Q("update records set payload=$2,updated_at=now() where record_key=$1",[key,outer]);res.redirect("/r/"+req.params.type)}));
app.get("/greenair-logo",(req,res)=>res.redirect("https://greenair-bacnet-explorer-web.onrender.com/favicon.ico"));
// Expiring read-only customer invoice links. Treat tokens as confidential.
app.get("/invoice/shared/:token",async(req,res)=>{
  res.set("Cache-Control","no-store").set("Referrer-Policy","no-referrer").set("X-Robots-Tag","noindex, nofollow");
  if(!/^[a-f0-9]{64}$/.test(req.params.token))return res.status(404).send("Link unavailable");
  try{
    const hash=require("crypto").createHash("sha256").update(req.params.token).digest("hex");
    const q=await Q("SELECT records.payload,records.record_key FROM invoice_share_links JOIN records ON records.record_key=invoice_share_links.record_key WHERE token_hash=$1 AND expires_at>now() AND records.record_type='invoice'",[hash]);
    if(!q.rowCount)return res.status(404).send("Link expired or unavailable");
    const invoice=q.rows[0];
    const photos=(await Q("select id,filename from invoice_photos where invoice_key=$1 order by id",[invoice.record_key])).rows;
    renderGreenairInvoice(res,D(invoice.payload),"",false,"invoice",null,photos,req.params.token);
  }catch(e){console.error("invoice share",e.message);res.status(503).send("Invoice unavailable");}
});
// Serve only photos belonging to the invoice authorised by this unexpired share token.
app.get("/invoice/shared/:token/photo/:photoId",async(req,res)=>{
  res.set("Cache-Control","private, no-store").set("Referrer-Policy","no-referrer").set("X-Robots-Tag","noindex, nofollow");
  if(!/^[a-f0-9]{64}$/.test(req.params.token)||!/^[1-9][0-9]{0,17}$/.test(req.params.photoId))return res.sendStatus(404);
  try{
    const hash=require("crypto").createHash("sha256").update(req.params.token).digest("hex");
    const r=(await Q("select p.mime,p.photo from invoice_photos p join invoice_share_links s on s.record_key=p.invoice_key join records r on r.record_key=p.invoice_key and r.record_type='invoice' where s.token_hash=$1 and s.expires_at>now() and p.id=$2",[hash,req.params.photoId])).rows[0];
    if(!r||!["image/jpeg","image/png","image/webp"].includes(r.mime))return res.sendStatus(404);
    res.type(r.mime).send(r.photo);
  }catch(e){console.error("Shared invoice photo",e.message);res.sendStatus(503);}
});
app.get("/invoice/email/:id",(req,res)=>A(req,res,async()=>{
  try{
    const key="invoice:"+req.params.id;
    const r=await Q("SELECT payload FROM records WHERE record_key=$1 AND record_type='invoice'",[key]);
    if(!r.rowCount)return res.status(404).send("Invoice not found");
    const v=D(r.rows[0].payload);
    let email=v.CustomerEmail||v.Email||"";
    if(!email&&v.CustomerKey){
      const c=await Q("SELECT payload FROM records WHERE record_key=$1",[v.CustomerKey]);
      if(c.rowCount)email=pick(D(c.rows[0].payload),"Email","EmailAddress");
    }
    if(!email)return res.status(400).send(L("Missing email",'<div class=c>Add a customer email first.</div>',req.session.user));
    const crypto=require("crypto"),token=crypto.randomBytes(32).toString("hex");
    const hash=crypto.createHash("sha256").update(token).digest("hex");
    await Q("INSERT INTO invoice_share_links(token_hash,record_key,expires_at) VALUES($1,$2,now()+interval '30 days')",[hash,key]);
    const view="https://greenair-invoice-v25-staging.onrender.com/invoice/shared/"+token;
    const subject="Greenair Tax Invoice "+(v.Number||"");
    const body=["Hi "+(v.CustomerName||"")+",","","Your Greenair Tax Invoice "+(v.Number||"")+" (including any attached photos and reports) is available here:",view,"","This link expires in 30 days.","","Thank you,","Greenair"].join(String.fromCharCode(13,10));
    const mailto="mailto:"+encodeURIComponent(email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
    const html='<h1>Email invoice '+E(v.Number||"")+'</h1><div class=c><p>To: '+E(email)+'</p><p>The email draft includes a private invoice link with any attached photos and reports. It expires after 30 days.</p><p><a href="'+E(mailto)+'">Open email app with invoice link</a></p><p><a href="'+E(view)+'" target="_blank" rel="noopener noreferrer">Test customer invoice link</a></p><p><a href="/invoice/view/'+encodeURIComponent(req.params.id)+'">Back to invoice</a></p><small>No email is sent until you press Send in your email app.</small></div>';
    res.set("Cache-Control","no-store").send(L("Email invoice",html,req.session.user));
  }catch(e){console.error("email draft",e.message);res.status(503).send(L("Email error",'<div class=c>Could not prepare the invoice email.</div>',req.session.user));}
}));
app.get("/quote/shared/:token",async(req,res)=>{
  res.set("Cache-Control","no-store").set("Referrer-Policy","no-referrer").set("X-Robots-Tag","noindex, nofollow");
  if(!/^[a-f0-9]{64}$/.test(req.params.token))return res.status(404).send("Link unavailable");
  try{
    const hash=require("crypto").createHash("sha256").update(req.params.token).digest("hex");
    const q=await Q("SELECT records.payload FROM invoice_share_links JOIN records ON records.record_key=invoice_share_links.record_key WHERE token_hash=$1 AND expires_at>now() AND records.record_type='quote'",[hash]);
    if(!q.rowCount)return res.status(404).send("Link expired or unavailable");
    renderGreenairInvoice(res,D(q.rows[0].payload),"",false,"quote");
  }catch(e){console.error("quote share",e.message);res.status(503).send("Quote unavailable");}
});
app.get("/quote/email/:id",(req,res)=>A(req,res,async()=>{
  try{
    const key="quote:"+req.params.id;
    const r=await Q("SELECT payload FROM records WHERE record_key=$1 AND record_type='quote'",[key]);
    if(!r.rowCount)return res.status(404).send("Quote not found");
    const v=D(r.rows[0].payload);
    let email=v.CustomerEmail||v.Email||"";
    if(!email&&v.CustomerKey){
      const c=await Q("SELECT payload FROM records WHERE record_key=$1",[v.CustomerKey]);
      if(c.rowCount)email=pick(D(c.rows[0].payload),"Email","EmailAddress");
    }
    if(!email)return res.status(400).send(L("Missing email",'<div class=c>Add a customer email first.</div>',req.session.user));
    const crypto=require("crypto"),token=crypto.randomBytes(32).toString("hex");
    const hash=crypto.createHash("sha256").update(token).digest("hex");
    await Q("INSERT INTO invoice_share_links(token_hash,record_key,expires_at) VALUES($1,$2,now()+interval '30 days')",[hash,key]);
    const view="https://greenair-invoice-v25-staging.onrender.com/quote/shared/"+token;
    const subject="Greenair Quotation "+(v.Number||"");
    const body=["Hi "+(v.CustomerName||"")+",","","Your Greenair Quotation "+(v.Number||"")+" is available here:",view,"","This link expires in 30 days.","","Thank you,","Greenair"].join(String.fromCharCode(13,10));
    const mailto="mailto:"+encodeURIComponent(email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
    const html='<h1>Email quote '+E(v.Number||"")+'</h1><div class=c><p>To: '+E(email)+'</p><p>The email draft includes a private quote link. It expires after 30 days.</p><p><a href="'+E(mailto)+'">Open email app with quote link</a></p><p><a href="'+E(view)+'" target="_blank" rel="noopener noreferrer">Test customer quote link</a></p><p><a href="/quote/view/'+encodeURIComponent(req.params.id)+'">Back to quote</a></p><small>No email is sent until you press Send in your email app.</small></div>';
    res.set("Cache-Control","no-store").send(L("Email quote",html,req.session.user));
  }catch(e){console.error("email draft",e.message);res.status(503).send(L("Email error",'<div class=c>Could not prepare the quote email.</div>',req.session.user));}
}));
function quoteActivity(i){const name=[i.Product,i.ProductName,i.Name].find(x=>typeof x==="string"&&x.trim())?.trim()||"",desc=String(i.Description||"").trim();return (name?'<strong style="display:block">'+E(name)+'</strong>':"")+(desc&&desc!==name?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+E(desc)+'</div>':"");}

const serviceReportFields=[
 ["technician","Technician",120,false],
 ["equipment","Equipment / model / serial number",500,true],
 ["findings","Faults / findings",4000,true],
 ["work","Work completed",4000,true],
 ["recommendations","Recommendations / further work",4000,true]
];
function invoiceReportValues(value){
 const report={};
 if(!value||typeof value!=="object")return report;
 for(const [key,,max] of serviceReportFields){
  if(typeof value[key]==="string")report[key]=value[key].trim().slice(0,max);
 }
 return report;
}
function invoiceReportSection(v){
 const report=invoiceReportValues(v.ServiceReport);
 if(!Object.values(report).some(Boolean))return "";
 return '<section class="service-report" style="break-before:page;page-break-before:always;margin-top:32px;overflow-wrap:anywhere"><style>.service-report h2{color:#377f39;font-size:26px;margin:0 0 14px}.service-report h3{color:#377f39;margin:20px 0 6px;font-size:16px;break-after:avoid}.service-report .report-copy{white-space:pre-wrap;line-height:1.5;margin:0 0 10px}.service-report .report-meta{border-bottom:1px solid #cbdcc7;padding-bottom:14px;line-height:1.5}</style><h2>Greenair Service Report</h2><div class="report-meta"><b>Invoice:</b> '+E(v.Number||"")+'<br><b>Customer:</b> '+E(v.CustomerName||"")+(v.CustomerAddress?'<br><b>Site:</b> '+E(v.CustomerAddress):"")+'</div>'+serviceReportFields.filter(([key])=>report[key]).map(([key,label])=>'<h3>'+E(label)+'</h3><div class="report-copy">'+E(report[key])+'</div>').join("")+'</section>';
}
app.get("/invoice/report/:id",(req,res)=>A(req,res,async()=>{
 try{
  const r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",["invoice:"+req.params.id])).rows[0];
  if(!r)return res.status(404).send("Invoice not found");
  const v=D(r.payload),report=invoiceReportValues(v.ServiceReport),csrf=req.session.invoiceReportCsrf||(req.session.invoiceReportCsrf=require("crypto").randomBytes(32).toString("hex"));
  const fields=serviceReportFields.map(([key,label,max,multi])=>'<p><label for="report-'+key+'"><b>'+E(label)+'</b></label><br>'+(multi?'<textarea id="report-'+key+'" name="'+key+'" rows="'+(key==="equipment"?3:5)+'" maxlength="'+max+'" style="box-sizing:border-box;width:100%;padding:10px;border:1px solid #ccd2d8;border-radius:7px;font:inherit;resize:vertical">'+E(report[key]||"")+'</textarea>':'<input id="report-'+key+'" name="'+key+'" maxlength="'+max+'" value="'+E(report[key]||"")+'" style="width:100%;box-sizing:border-box">')+'</p>').join("");
  const back="/invoice/view/"+encodeURIComponent(req.params.id);
  res.set("Cache-Control","no-store").send(L("Service report",'<h1>Service Report</h1><div class=c><p><b>Invoice '+E(v.Number||"")+'</b> · '+E(v.CustomerName||"")+'</p><p>This optional report is visible to your customer and appears on a separate page when printing or saving the invoice as PDF. Leave all fields blank to remove the report.</p><form method=post><input type=hidden name=csrf value="'+E(csrf)+'">'+fields+'<button type=submit>Save Report</button> <a href="'+back+'">Cancel</a></form></div>',req.session.user));
 }catch(e){console.error("Invoice report page",e.message);res.status(500).send("Service report unavailable");}
}));
app.post("/invoice/report/:id",(req,res)=>A(req,res,async()=>{
 if(!req.session.invoiceReportCsrf||req.body.csrf!==req.session.invoiceReportCsrf)return res.sendStatus(403);
 for(const [key,,max] of serviceReportFields){
  const value=req.body[key];
  if(value!==undefined&&(typeof value!=="string"||value.length>max))return res.status(400).send("Invalid or oversized report field");
 }
 const report=invoiceReportValues(req.body);
 try{
  // Preserve the invoice's existing JSON representation and all financial fields.
  const result=await Q("update records set payload=case when jsonb_typeof(payload->'Json')='string' then jsonb_set(payload,'{Json}',to_jsonb(((payload->>'Json')::jsonb || jsonb_build_object('ServiceReport',$2::jsonb))::text)) when jsonb_typeof(payload->'Json')='object' then jsonb_set(payload,'{Json}',(payload->'Json') || jsonb_build_object('ServiceReport',$2::jsonb)) else payload || jsonb_build_object('ServiceReport',$2::jsonb) end,updated_at=now() where record_key=$1 and record_type='invoice'",["invoice:"+req.params.id,JSON.stringify(report)]);
  if(!result.rowCount)return res.status(404).send("Invoice not found");
  res.redirect("/invoice/view/"+encodeURIComponent(req.params.id));
 }catch(e){console.error("Invoice report save",e.message);res.status(500).send("Service report could not be saved");}
}));


const poolChemicalFields=[
 ["testDate","Test date","",40,"date"],["technician","Technician","",120,"text"],["waterBody","Pool / spa / location","",160,"text"],
 ["ph","pH","",40,"reading"],["freeChlorine","Free chlorine","ppm",40,"reading"],["totalChlorine","Total chlorine","ppm",40,"reading"],["combinedChlorine","Combined chlorine","ppm",40,"reading"],
 ["alkalinity","Total alkalinity","ppm",40,"reading"],["calciumHardness","Calcium hardness","ppm",40,"reading"],["stabiliser","Stabiliser (cyanuric acid)","ppm",40,"reading"],["salt","Salt","ppm",40,"reading"],["phosphates","Phosphates","ppb",40,"reading"],["temperature","Water temperature","°C",40,"reading"],
 ["chemicalsAdded","Chemicals added / quantities","",2000,"notes"],["recommendations","Recommendations / follow-up","",2000,"notes"]
];
function poolChemicalValues(value){
 const report={};
 if(!value||typeof value!=="object")return report;
 for(const [key,,,max] of poolChemicalFields)if(typeof value[key]==="string"&&value[key].trim())report[key]=value[key].trim().slice(0,max);
 return report;
}
function poolChemicalSection(v){
 const report=poolChemicalValues(v.PoolChemicalReport);
 if(!Object.keys(report).length)return "";
 const meta=poolChemicalFields.filter(([key,,,,type])=>type!=="reading"&&type!=="notes"&&report[key]);
 const readings=poolChemicalFields.filter(([key,,,,type])=>type==="reading"&&report[key]);
 const notes=poolChemicalFields.filter(([key,,,,type])=>type==="notes"&&report[key]);
 return '<section class="pool-chemical-report"><style>.pool-chemical-report{break-before:page;page-break-before:always;margin-top:32px;overflow-wrap:anywhere}.pool-chemical-report h2{color:#377f39;margin:0 0 14px;font-size:26px}.pool-chemical-report h3{color:#377f39;margin:16px 0 6px;break-after:avoid}.pool-chemical-report .water-meta{line-height:1.5;margin-bottom:16px}.pool-chemical-report table{width:100%;min-width:0;table-layout:fixed;white-space:normal}.pool-chemical-report th{background:#e4f1dc}.pool-chemical-report th,.pool-chemical-report td{padding:8px;overflow-wrap:anywhere}.pool-chemical-report tr{break-inside:avoid}.pool-chemical-report .water-notes{white-space:pre-wrap;line-height:1.4}</style><h2>Greenair Pool Chemical Report</h2><div class="water-meta"><b>Invoice:</b> '+E(v.Number||"")+'<br><b>Customer:</b> '+E(v.CustomerName||"")+(v.CustomerAddress?'<br><b>Site:</b> '+E(v.CustomerAddress):"")+meta.map(([key,label])=>'<br><b>'+E(label)+':</b> '+E(report[key])).join("")+'</div>'+(readings.length?'<table><thead><tr><th>Water test</th><th>Reading</th><th>Unit</th></tr></thead><tbody>'+readings.map(([key,label,unit])=>'<tr><td>'+E(label)+'</td><td>'+E(report[key])+'</td><td>'+E(unit||"—")+'</td></tr>').join("")+'</tbody></table>':"")+notes.map(([key,label])=>'<h3>'+E(label)+'</h3><div class="water-notes">'+E(report[key])+'</div>').join("")+'</section>';
}
app.get("/invoice/pool-report/:id",(req,res)=>A(req,res,async()=>{
 try{
  const r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",["invoice:"+req.params.id])).rows[0];
  if(!r)return res.status(404).send("Invoice not found");
  const v=D(r.payload),report=poolChemicalValues(v.PoolChemicalReport),csrf=req.session.poolReportCsrf||(req.session.poolReportCsrf=require("crypto").randomBytes(32).toString("hex"));
  const field=([key,label,unit,max,type])=>'<label class="water-field" for="water-'+key+'"><b>'+E(label)+(unit?' ('+E(unit)+')':"")+'</b>'+(type==="notes"?'<textarea id="water-'+key+'" name="'+key+'" maxlength="'+max+'" rows="4">'+E(report[key]||"")+'</textarea>':'<input id="water-'+key+'" name="'+key+'" type="'+(type==="date"?"date":"text")+'" maxlength="'+max+'" value="'+E(report[key]||"")+'"'+(type==="reading"?' placeholder="Enter reading"':"")+'>')+'</label>';
  const group=t=>poolChemicalFields.filter((f)=>t.includes(f[4])).map(field).join("");
  const back="/invoice/view/"+encodeURIComponent(req.params.id);
  res.set("Cache-Control","no-store").send(L("Pool Chemical Report",'<style>.water-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}.water-field{display:flex;flex-direction:column;gap:6px;margin:8px 0;min-width:0}.water-field input,.water-field textarea{box-sizing:border-box;width:100%;font:inherit;padding:10px;border:1px solid #ccd2d8;border-radius:7px}.water-field textarea{resize:vertical}.water-grid+h2{margin-top:26px}</style><h1>Pool Chemical Report</h1><div class=c><p><b>Invoice '+E(v.Number||"")+'</b> · '+E(v.CustomerName||"")+'</p><p>Enter tested readings only (including values such as &lt;2 or &gt;800). Leave untested fields blank. This optional report is shared with the customer and prints on a separate page. Clear all fields to remove it.</p><form method=post><input type=hidden name=csrf value="'+E(csrf)+'"><div class="water-grid">'+group(["date","text"])+'</div><h2>Water test results</h2><div class="water-grid">'+group(["reading"])+'</div><h2>Service notes</h2>'+group(["notes"])+'<button type=submit>Save Pool Chemical Report</button> <a href="'+back+'">Cancel</a></form></div>',req.session.user));
 }catch(e){console.error("Pool chemical report page",e.message);res.status(500).send("Pool chemical report unavailable");}
}));
app.post("/invoice/pool-report/:id",(req,res)=>A(req,res,async()=>{
 if(!req.session.poolReportCsrf||req.body.csrf!==req.session.poolReportCsrf)return res.sendStatus(403);
 for(const [key,,,max] of poolChemicalFields){
  const value=req.body[key];
  if(value!==undefined&&(typeof value!=="string"||value.length>max))return res.status(400).send("Invalid or oversized pool report field");
 }
 const report=poolChemicalValues(req.body);
 if(report.testDate&&!/^\d{4}-\d{2}-\d{2}$/.test(report.testDate))return res.status(400).send("Invalid test date");
 try{
  const result=await Q("update records set payload=case when jsonb_typeof(payload->'Json')='string' then jsonb_set(payload,'{Json}',to_jsonb(((payload->>'Json')::jsonb || jsonb_build_object('PoolChemicalReport',$2::jsonb))::text)) when jsonb_typeof(payload->'Json')='object' then jsonb_set(payload,'{Json}',(payload->'Json') || jsonb_build_object('PoolChemicalReport',$2::jsonb)) else payload || jsonb_build_object('PoolChemicalReport',$2::jsonb) end,updated_at=now() where record_key=$1 and record_type='invoice'",["invoice:"+req.params.id,JSON.stringify(report)]);
  if(!result.rowCount)return res.status(404).send("Invoice not found");
  res.redirect("/invoice/view/"+encodeURIComponent(req.params.id));
 }catch(e){console.error("Pool chemical report save",e.message);res.status(500).send("Pool chemical report could not be saved");}
}));
function renderGreenairInvoice(res,v,id,user,kind="invoice",paymentState=null,photos=[],shareToken=""){
 const brochureUrl=kind==="quote"?quoteBrochureUrl(v.BrochureUrl):"";
 const brochureLink=brochureUrl?'<p><a href="'+E(brochureUrl)+'" target="_blank" rel="noopener noreferrer">View brochure</a></p>':"";
 let items=Array.isArray(v.Items)?v.Items:[],money=n=>Number(n||0).toLocaleString("en-AU",{minimumFractionDigits:2,maximumFractionDigits:2}),date=x=>{let d=new Date(x);return isNaN(d)?"":d.toLocaleDateString("en-AU")};let total=Number(v.Total||0),subtotal=v.Subtotal!=null?Number(v.Subtotal):total/1.1,gst=v.Gst!=null?Number(v.Gst):total-subtotal;let rows=items.map(i=>`<tr><td>${kind==="quote"?quoteActivity(i):E(i.Description||i.Name||"")}</td><td>${E(i.Quantity||1)}</td><td>${E(money(i.UnitPrice||i.Rate))}</td><td>${E(money(Number(i.Quantity||1)*Number(i.UnitPrice||i.Rate||0)))}</td></tr>`).join("");res.send(L((kind==="quote"?"Quote ":"Invoice ")+(v.Number||""),`<style>.inv{background:#fff;max-width:900px;margin:auto;padding:34px;color:#444}.green{color:#69ad45}.invtop{display:flex;justify-content:space-between;gap:30px}.brand{text-align:right;min-width:300px}.brand h1{font-size:30px;font-weight:400;margin:18px 0 0}.logoFix{width:280px;max-width:100%;box-sizing:border-box;background:linear-gradient(180deg,#075d12,#159a29 48%,#064d0e);border:3px solid #173c1d;color:#f1f1f1;font-family:Georgia,serif;font-size:38px;line-height:1;font-weight:700;letter-spacing:2px;text-align:center;padding:10px 12px;text-shadow:2px 2px 2px #222;white-space:nowrap;overflow:hidden}.bill{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin:24px 0}.meta td{padding:3px 12px 3px 0;border:0}.items{width:100%;border-collapse:collapse}.items th{background:#e4f1dc;text-align:left;font-weight:400;padding:8px}.items td{padding:8px;border:0}${kind==="quote"?".items td{vertical-align:top}.items td strong{margin-bottom:4px}":""}.totals{margin:250px 0 55px auto;width:300px}.totals td{border:0;padding:5px}.balance{font-size:22px;color:#69ad45}.pay{background:#e4f1dc;padding:16px;display:flex;justify-content:space-between}.case{margin:25px 0}.actions{margin:18px auto;max-width:900px}@media(max-width:600px){.w{padding:8px}.inv{padding:16px;overflow:hidden}.invtop,.bill,.pay{display:block}.brand{text-align:left;margin-top:18px;min-width:0}.brand h1{margin-top:14px}.logoFix{width:100%;font-size:32px;letter-spacing:1px;padding:10px 8px}.brand img{margin-left:0!important;max-height:90px;object-fit:contain}.bill{margin-top:18px}.meta{width:100%;min-width:0!important;table-layout:fixed}.meta td{font-size:14px;overflow-wrap:anywhere}.items{width:100%!important;min-width:0!important;table-layout:fixed;font-size:11px}.items th,.items td{padding:6px 3px;overflow-wrap:anywhere}.items th:first-child,.items td:first-child{width:44%}.totals{margin-top:80px;width:100%;min-width:0}.pay{font-size:13px;overflow-wrap:anywhere}}@media print{@page{size:A4;margin:12mm}*,*::before,*::after{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}header,.actions{display:none!important}.inv{max-width:none;padding:12px}.w{max-width:none;padding:0}.logoFix{background:#087b20!important;color:#fff!important;border:3px solid #173c1d!important}.items th,.pay{background:#e4f1dc!important}.green,.balance{color:#69ad45!important}}</style><div class=inv><div class=invtop><div><b>Greenair</b><br>ABN 60202774371<br>Adelaide, SA<br>Locky 0412 395 325 | Brayden 0434 807 232<br>greenair.controls@gmail.com</div><div class=brand><div class="logoFix">GREENAIR</div><h1 class=green>${kind==="quote"?"Quotation":"Tax Invoice"}</h1></div></div><div class=bill><div><span class=green>${kind==="quote"?"QUOTE TO":"INVOICE TO"}</span><br><br><b>${E(v.CustomerName||"")}</b><br>${E(v.CustomerAddress||v.Address||"")}</div><table class=meta><tr><td>${kind==="quote"?"QUOTE":"INVOICE"}</td><td>${E(v.Number||"")}</td></tr>${kind==="invoice"&&v.OrderNumber?`<tr><td>ORDER NUMBER</td><td>${E(v.OrderNumber)}</td></tr>`:""}<tr><td>DATE</td><td>${E(date(v.IssueDate))}</td></tr><tr><td>TERMS</td><td>${E(v.Terms||"Due on receipt")}</td></tr><tr><td>DUE DATE</td><td>${E(date(v.DueDate||v.IssueDate))}</td></tr></table></div><p><b>Email status:</b> ${E(v.EmailStatus||"Not sent")}${v.EmailSentUtc?" • Sent "+E(date(v.EmailSentUtc)):""}${v.EmailOpenedUtc?" • Opened "+E(new Date(v.EmailOpenedUtc).toLocaleString("en-AU")):""}</p><div class=case>CASE NO &nbsp;&nbsp;&nbsp;&nbsp; ${E(v.CaseNo||v.Job||v.Description||"")}</div>${brochureLink}<table class=items><tr><th>ACTIVITY</th><th>QTY</th><th>RATE${v.GstExclusive===true?" (EX GST)":""}</th><th>AMOUNT</th></tr>${rows}</table><table class=totals><tr><td>SUBTOTAL</td><td>${money(subtotal)}</td></tr><tr><td>GST TOTAL</td><td>${money(gst)}</td></tr><tr><td>TOTAL</td><td>${money(total)}</td></tr><tr class=balance><td>BALANCE DUE</td><td>A${money(paymentState?paymentState.balance:total)}</td></tr>${paymentState?`<tr><td>PAYMENTS RECEIVED</td><td>A${money(paymentState.paid)}</td></tr>`:""}</table><div class=pay><div><b>BANK TRANSFER</b><br>Account: Lochlan Weeks<br>BSB: 062-692 &nbsp;&nbsp; Account: 83543903<br>Reference: ${E(v.Number||"")}</div><div class=green>PAYMENT</div></div>${kind==="invoice"?invoiceReportSection(v)+poolChemicalSection(v):""}${kind==="invoice"&&photos.length?`<section style="break-before:page;page-break-before:always;margin-top:30px"><h2>Invoice photos</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">${photos.map(p=>`<figure style="margin:0;break-inside:avoid"><img src="${shareToken?"/invoice/shared/"+encodeURIComponent(shareToken)+"/photo/"+encodeURIComponent(p.id):"/invoice/photo/"+encodeURIComponent(p.id)}" alt="${E(p.filename)}" style="max-width:100%;max-height:500px;object-fit:contain"><figcaption>${E(p.filename)}</figcaption></figure>`).join("")}</div></section>`:""}</div>${user && kind==="quote" ? `<div class=actions><a href="/quote/edit/${encodeURIComponent(id)}"><button type=button>Edit Quote</button></a> <button onclick="window.print()">Print / Save PDF</button> <a href="/quote/email/${encodeURIComponent(id)}"><button type=button>Email Quote</button></a></div>` : user && kind==="invoice" ? `<div class=actions><a href="/invoice/edit/${encodeURIComponent(id)}"><button>Edit Invoice</button></a> <a href="/invoice/payment/${encodeURIComponent(id)}"><button type=button>Record Payment</button></a> <a href="/invoice/report/${encodeURIComponent(id)}"><button type=button>${Object.values(invoiceReportValues(v.ServiceReport)).some(Boolean)?"Edit Service Report":"Add Service Report"}</button></a> <a href="/invoice/pool-report/${encodeURIComponent(id)}"><button type=button>${Object.keys(poolChemicalValues(v.PoolChemicalReport)).length?"Edit Pool Chemical Report":"Add Pool Chemical Report"}</button></a> <a href="/invoice/photos/${encodeURIComponent(id)}"><button type=button>Add / Manage Photos</button></a> <button onclick="window.print()">Print / Save PDF</button> <a href="/invoice/email/${encodeURIComponent(id)}" target="_blank" rel="noopener"><button type=button>Email Invoice</button></a></div>` : `<div class=actions><button onclick="window.print()">Print / Save PDF</button></div>`}`,user))}
async function invoicePaymentState(id,v){
 const rows=(await Q("select payload from records where record_type='payment'")).rows;
 const related=rows.map(r=>D(r.payload)).filter(p=>[p.InvoiceId,p.InvoiceID,p.InvoiceKey,p.InvoiceNumber,p.InvoiceNo].some(k=>String(k)===id||String(k)==="invoice:"+id||String(k)===String(v.Number)));
 const amount=p=>Number(p.Amount??p.PaymentAmount??p.AmountPaid??0)||0;
 const paid=related.reduce((sum,p)=>sum+Math.max(0,amount(p)),0);
 const total=Number(v.Total)||0;
 const legacy=Number(v.AmountPaid??v.PaidAmount??v.TotalPaid??0)||0;
 const effective=Math.max(paid,legacy);
 return {related,paid:effective,total,balance:Math.max(0,Math.round((total-effective)*100)/100)};
}
app.get("/invoice/payment/:id",(req,res)=>A(req,res,async()=>{
 const id=req.params.id,r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",["invoice:"+id])).rows[0];
 if(!r)return res.status(404).send("Invoice not found");
 const v=D(r.payload),state=await invoicePaymentState(id,v);
 const fmt=n=>Number(n).toLocaleString("en-AU",{style:"currency",currency:"AUD"});
 const history=state.related.map(p=>`<tr><td>${E(String(p.PaymentDate||p.Date||"").slice(0,10))}</td><td>${E(p.Method||"")}</td><td>${E(fmt(p.Amount??p.PaymentAmount??p.AmountPaid))}</td><td>${E(p.Reference||"")}</td></tr>`).join("");
 res.send(L("Record Payment",`<h1>Record Payment</h1><div class=c><p><b>Invoice ${E(v.Number||id)}</b> • ${E(v.CustomerName||"")}</p><p>Total: ${E(fmt(state.total))} • Received: ${E(fmt(state.paid))} • <b>Outstanding: ${E(fmt(state.balance))}</b></p></div><div class=c><form method=post><p><label>Amount received (AUD)<br><input type=number name=amount min=0.01 step=0.01 max="${state.balance.toFixed(2)}" value="${state.balance.toFixed(2)}" required></label></p><p><label>Payment date<br><input type=date name=date value="${new Date().toISOString().slice(0,10)}" required></label></p><p><label>Method<br><select name=method><option>Bank transfer</option><option>Cash</option><option>Card</option><option>EFTPOS</option><option>Other</option></select></label></p><p><label>Reference (optional)<br><input name=reference maxlength=120></label></p><button ${state.balance<=0?"disabled":""}>Save Payment</button> <a href="/invoice/view/${encodeURIComponent(id)}">Cancel</a></form></div><div class="c scroll"><h2>Payment history</h2><table><tr><th>Date</th><th>Method</th><th>Amount</th><th>Reference</th></tr>${history}</table></div>`,req.session.user));
}));
app.post("/invoice/payment/:id",(req,res)=>A(req,res,async()=>{
 const id=req.params.id,r=(await Q("select payload from records where record_key=$1 and record_type='invoice'",["invoice:"+id])).rows[0];
 if(!r)return res.status(404).send("Invoice not found");
 const v=D(r.payload),state=await invoicePaymentState(id,v);
 const amount=Number(req.body.amount),date=String(req.body.date||""),method=String(req.body.method||""),reference=String(req.body.reference||"").trim();
 if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100||amount>state.balance+0.001||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)||isNaN(new Date(date).getTime())||!["Bank transfer","Cash","Card","EFTPOS","Other"].includes(method)||reference.length>120)return res.status(400).send("Invalid payment details or amount exceeds outstanding balance.");
 const pid=U(),payment={InvoiceId:id,InvoiceKey:"invoice:"+id,InvoiceNumber:String(v.Number||""),Amount:amount,PaymentDate:date,Method:method,Reference:reference};
 await Q("insert into records(record_key,record_type,payload) values($1,'payment',$2)",["payment:"+pid,{Id:pid,Key:"payment:"+pid,Type:"payment",Deleted:false,Json:J(payment)}]);
 res.redirect("/invoice/view/"+encodeURIComponent(id));
}));
app.get("/invoice/receipts/:id",(req,res)=>res.redirect("/receipts?invoice="+encodeURIComponent("invoice:"+req.params.id)));
app.get("/invoice/view/:id",(req,res)=>A(req,res,async()=>{const key="invoice:"+req.params.id;const r=(await Q("select payload from records where record_key=$1",[key])).rows[0];if(!r)return res.status(404).send("Invoice not found");const v=D(r.payload),state=await invoicePaymentState(req.params.id,v);const photos=(await Q("select id,filename from invoice_photos where invoice_key=$1 order by id", [key])).rows;renderGreenairInvoice(res,v,req.params.id,req.session.user,"invoice",state,photos);}));

const photoUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:8}});
app.get("/invoice/photos/:id",(req,res)=>A(req,res,async()=>{
 const key="invoice:"+req.params.id;
 if(!(await Q("select 1 from records where record_key=$1 and record_type='invoice'",[key])).rowCount)return res.status(404).send("Invoice not found");
 const photos=(await Q("select id,filename from invoice_photos where invoice_key=$1 order by id",[key])).rows;
 res.send(L("Invoice Photos",`<h1>Invoice photos</h1><p><a href="/invoice/view/${encodeURIComponent(req.params.id)}">Back to invoice</a></p><div class=c><form method=post enctype="multipart/form-data"><label><b>Add photos (up to 8 at once, 8 MB each)</b><br><input type=file name=photos accept="image/jpeg,image/png,image/webp" multiple required></label><p>Photos appear on a separate page when printing or saving the invoice as PDF.</p><button>Upload photos</button></form></div><div class=c><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px">${photos.map(p=>`<div><a href="/invoice/photo/${p.id}" target="_blank"><img src="/invoice/photo/${p.id}" style="width:100%;max-height:240px;object-fit:contain" alt="${E(p.filename)}"></a><div>${E(p.filename)}</div><form method=post action="/invoice/photos/${encodeURIComponent(req.params.id)}/delete/${p.id}" onsubmit="return confirm('Delete this photo?')"><button type=submit>Delete photo</button></form></div>`).join("")||"No photos attached yet."}</div></div>`,req.session.user));
}));
app.post("/invoice/photos/:id",photoUpload.array("photos",8),(req,res)=>A(req,res,async()=>{
 const key="invoice:"+req.params.id;
 if(!(await Q("select 1 from records where record_key=$1 and record_type='invoice'",[key])).rowCount)return res.status(404).send("Invoice not found");
 try{
  if(!req.files?.length)return res.status(400).send("Select photos");
  for(const f of req.files){
   if(!["image/jpeg","image/png","image/webp"].includes(f.mimetype)||!((f.mimetype==="image/jpeg"&&f.buffer.subarray(0,3).equals(Buffer.from([255,216,255])))||(f.mimetype==="image/png"&&f.buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(f.mimetype==="image/webp"&&f.buffer.toString("ascii",0,4)==="RIFF"&&f.buffer.toString("ascii",8,12)==="WEBP")))return res.status(400).send("Only valid JPG, PNG and WebP photos are allowed");
  }
  for(const f of req.files)await Q("insert into invoice_photos(invoice_key,filename,mime,photo) values($1,$2,$3,$4)",[key,f.originalname.slice(0,180),f.mimetype,f.buffer]);
  res.redirect("/invoice/photos/"+encodeURIComponent(req.params.id));
 }catch(e){console.error("photo upload",e);res.status(500).send("Photo upload failed");}
}));
app.get("/invoice/photo/:photoId",(req,res)=>A(req,res,async()=>{
 const r=(await Q("select mime,photo from invoice_photos where id=$1",[req.params.photoId])).rows[0];
 if(!r)return res.sendStatus(404);
 res.set("Cache-Control","private, no-store");res.type(r.mime);res.send(r.photo);
}));
app.post("/invoice/photos/:id/delete/:photoId",(req,res)=>A(req,res,async()=>{
 await Q("delete from invoice_photos where id=$1 and invoice_key=$2",[req.params.photoId,"invoice:"+req.params.id]);
 res.redirect("/invoice/photos/"+encodeURIComponent(req.params.id));
}));
app.get("/backup",(req,res)=>A(req,res,()=>res.send(L("Backup",'<h1>Backup & Migration</h1><div class=c><h2>Import Greenair v2 JSON</h2><form method=post action="/import" enctype="multipart/form-data"><input type=file name=backup accept=".json" required> <button>Import</button></form></div><div class=c><form method=post action="/snapshot"><button>Create server snapshot</button></form><p><a href="/export">Download current JSON export</a></p></div>',req.session.user))));
app.post("/import",upload.single("backup"),(req,res)=>A(req,res,async()=>{try{let d=JSON.parse(req.file.buffer.toString()),r=d.Records||d.records;if(!r)throw Error("No Records map found");let c=await pool.connect();try{await c.query("begin");for(let[k,v]of Object.entries(r)){let t=k.includes(":")?k.split(":")[0]:(v.Type||v.type||"unknown").toLowerCase();await c.query("insert into records(record_key,record_type,payload) values($1,$2,$3) on conflict(record_key) do update set record_type=excluded.record_type,payload=excluded.payload,updated_at=now()",[k,t,v])}await c.query("commit")}catch(e){await c.query("rollback");throw e}finally{c.release()}res.redirect("/")}catch(e){res.status(400).send(L("Import error",'<div class=c>'+E(e.message)+'</div>',req.session.user))}}));
app.post("/snapshot",(req,res)=>A(req,res,async()=>{let r=(await Q("select record_key,payload from records")).rows,o=Object.fromEntries(r.map(x=>[x.record_key,x.payload]));await Q("insert into backups(record_count,payload) values($1,$2)",[r.length,o]);await Q("delete from backups where id not in(select id from backups order by id desc limit 50)");res.redirect("/backup")}));
app.get("/export",(req,res)=>A(req,res,async()=>{let r=(await Q("select record_key,payload from records")).rows;res.setHeader("Content-Disposition",'attachment; filename="greenair-web-backup.json"');res.json({SchemaVersion:2,ExportedUtc:new Date().toISOString(),Records:Object.fromEntries(r.map(x=>[x.record_key,x.payload]))})}));
// Staging-only scheduled database snapshots. These are NOT offsite disaster recovery.
const SNAPSHOT_INTERVAL_MS=24*60*60*1000;
async function scheduledSnapshot(){
  if(process.env.ENABLE_STAGING_SNAPSHOTS!=="true")return;
  const client=await pool.connect();
  let locked=false;
  try{
    const lock=await client.query("SELECT pg_try_advisory_lock(25370025) AS locked");
    locked=lock.rows[0].locked;
    if(!locked)return;
    await client.query("BEGIN");
    const recent=await client.query("SELECT created_at FROM backups ORDER BY created_at DESC LIMIT 1");
    if(recent.rows.length && Date.now()-new Date(recent.rows[0].created_at).getTime()<20*60*60*1000){
      await client.query("COMMIT");return;
    }
    const records=await client.query("SELECT record_key,payload FROM records ORDER BY record_key");
    const data=Object.fromEntries(records.rows.map(r=>[r.record_key,r.payload]));
    await client.query("INSERT INTO backups(record_count,payload) VALUES($1,$2)",[records.rowCount,data]);
    await client.query("DELETE FROM backups WHERE id NOT IN (SELECT id FROM backups ORDER BY id DESC LIMIT 14)");
    await client.query("COMMIT");
    console.log("Scheduled staging snapshot completed; records:",records.rowCount);
  }catch(err){
    await client.query("ROLLBACK").catch(()=>{});
    console.error("Scheduled staging snapshot failed:",err.message);
  }finally{
    if(locked)await client.query("SELECT pg_advisory_unlock(25370025)").catch(()=>{});
    client.release();
  }
}
// Portable offsite export of a retained snapshot, with an integrity digest.
// Download to a separate device or cloud drive; snapshots in this database are not offsite.
app.get("/backup/download/:id",(req,res)=>A(req,res,async()=>{
  try{
    if(!/^[1-9][0-9]{0,17}$/.test(req.params.id))return res.status(400).send("Invalid snapshot ID");
    const r=await Q("SELECT id,created_at,record_count,payload FROM backups WHERE id=$1",[req.params.id]);
    if(!r.rowCount)return res.status(404).send("Snapshot not found");
    const snapshot=r.rows[0],records=snapshot.payload||{};
    if(!records||typeof records!=="object"||Array.isArray(records))throw Error("Invalid snapshot contents");
    const keys=Object.keys(records).sort();
    if(keys.length!==snapshot.record_count)throw Error("Snapshot record count mismatch");
    const ordered=Object.fromEntries(keys.map(k=>[k,records[k]]));
    const crypto=require("crypto");
    const digest=crypto.createHash("sha256").update(JSON.stringify(ordered)).digest("hex");
    const date=new Date(snapshot.created_at).toISOString().slice(0,10);
    const exportData={SchemaVersion:2,ExportedUtc:new Date().toISOString(),SnapshotId:String(snapshot.id),SnapshotCreatedUtc:snapshot.created_at,RecordCount:keys.length,RecordsSha256:digest,Records:ordered};
    res.set("Cache-Control","no-store");
    res.set("X-Content-Type-Options","nosniff");
    res.set("Content-Disposition",'attachment; filename="greenair-invoice-v25-snapshot-'+date+'-'+snapshot.id+'.json"');
    res.type("application/json").send(JSON.stringify(exportData));
  }catch(err){
    console.error("snapshot export failed",err.message);
    res.status(500).send("Snapshot integrity check failed or export unavailable");
  }
}));
app.get("/backup/verify/:id",(req,res)=>A(req,res,async()=>{
  try{
    if(!/^[1-9][0-9]{0,17}$/.test(req.params.id))return res.status(400).json({ok:false,error:"invalid_snapshot_id"});
    const r=await Q("SELECT id,record_count,payload FROM backups WHERE id=$1",[req.params.id]);
    if(!r.rowCount)return res.status(404).json({ok:false,error:"snapshot_not_found"});
    const snapshot=r.rows[0],data=snapshot.payload;
    const valid=!!data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).length===snapshot.record_count;
    res.set("Cache-Control","no-store").json({ok:valid,snapshot_id:String(snapshot.id),record_count:snapshot.record_count,storage:"same_database",restore_tested:false});
  }catch(e){res.status(503).json({ok:false,error:"verification_unavailable"});}
}));
app.get("/backup/status",(req,res)=>A(req,res,async()=>{
  try{
    const result=await Q("SELECT id,created_at,record_count FROM backups ORDER BY id DESC LIMIT 14");
    res.json({snapshots_enabled:process.env.ENABLE_STAGING_SNAPSHOTS==="true",storage:"same_postgres_database_not_offsite",snapshots:result.rows});
  }catch(e){res.status(503).json({error:"backup_status_unavailable"});}
}));

const receiptUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:12*1024*1024,files:1}});
const receiptTypes={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
function receiptForm(invoices,selected=""){return `<div class=c><h2>Upload Receipt</h2><form method=post action="/receipts/upload" enctype="multipart/form-data"><p><label>Receipt photo or PDF<br><input type=file name=receipt accept="image/jpeg,image/png,image/webp,application/pdf" capture=environment required onchange="scanReceipt(this)"></label></p><p id=scanStatus role=status>Choose a receipt to scan and auto-fill details.</p><div class=g><label>Supplier<br><input name=supplier maxlength=200 required></label><label>Date<br><input name=receipt_date type=date></label><label>Total (AUD, incl. GST)<br><input name=amount type=number min=0 step=.01></label><label>GST (AUD)<br><input name=gst type=number min=0 step=.01></label></div><p><label>Attach to invoice (optional)<br><select name=invoice_key style="padding:10px;max-width:100%"><option value="">Separate receipt / no invoice</option>${invoices.map(x=>`<option value="${E(x.record_key)}" ${x.record_key===selected?"selected":""}>${E(x.number)} - ${E(x.customer)}</option>`).join("")}</select></label></p><p><label>Notes<br><input name=notes maxlength=1000 style="width:90%"></label></p><button>Save Receipt</button><script>async function scanReceipt(input){const f=input.files[0];if(!f)return;const form=input.form,status=document.getElementById("scanStatus");status.textContent="Scanning receipt...";const data=new FormData();data.append("receipt",f);try{const response=await fetch("/receipts/scan",{method:"POST",body:data});const result=await response.json();if(!response.ok)throw Error(result.error||"Scan failed");for(const key of ["supplier","receipt_date","amount","gst"]){if(result[key]!==null&&result[key]!==undefined&&result[key]!==""&&form.elements[key])form.elements[key].value=result[key]}status.textContent=(result.supplier||result.amount!==null?"Scan complete. Check the fields carefully before saving. ":"No details extracted. ")+(result.warning||"");}catch(e){status.textContent="Automatic scan unavailable: "+e.message+". Enter the details manually."}}</script><p><small>JPEG, PNG, WebP or PDF, up to 12 MB. Stored privately in PostgreSQL.</small></p></form></div>`;}

function parseReceiptText(text){
 const raw=String(text||"").replace(/\u00a0/g," "),lines=raw.split(/\r?\n/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
 const money=s=>{const m=[...String(s||"").matchAll(/(?:AUD\s*)?\$?\s*(-?\d{1,3}(?:,\d{3})*\.\d{2}|-?\d+\.\d{2})(?!\d)/gi)];return m.length?Number(m[m.length-1][1].replace(/,/g,"")):null};
 const labelValue=(pattern)=>{for(let i=lines.length-1;i>=0;i--){if(!pattern.test(lines[i]))continue;const direct=money(lines[i].replace(pattern,""));if(direct!==null)return direct;for(let j=i+1;j<=Math.min(i+2,lines.length-1);j++){if(/(?:total|gst|tax|balance|paid|amount|invoice|subtotal)/i.test(lines[j])&&!/^\$?\s*[\d,]+\.\d{2}\s*$/.test(lines[j]))break;const next=money(lines[j]);if(next!==null)return next;}}return null};
 const totalLabel=/\b(?:grand\s*total|invoice\s*total|total\s*(?:inc(?:luding)?\.?\s*(?:gst|tax)|due|payable|amount|aud)|amount\s*(?:payable|due|paid)|balance\s*due|total)\b\s*[:=\-]*/i;
 const taxLabel=/\b(?:gst\s*(?:amount|total|included|10%)?|tax\s*(?:amount|total|included))\b\s*[:=\-]*/i;
 let amount=labelValue(totalLabel),gst=null;
 // Australian Bunnings PowerPass digital receipts.
 // Match the explicit purchase total and GST, not PowerPass savings.
 const isBunnings=/\bBUNNINGS\b/i.test(raw);
 if(isBunnings){
   const totalLine=lines.find(line=>/^Total\s+\$?[\d,]+\.\d{2}\s*$/i.test(line))||lines.find(line=>/\bTotal\s+\$?[\d,]+\.\d{2}\b/i.test(line)&&!/savings|gst|sub\s*total/i.test(line));
   if(totalLine)amount=money(totalLine);
   const gstLine=lines.find(line=>/GST\s+INCLUDED\s+IN\s+THE\s+TOTAL/i.test(line));
   if(gstLine){const tax=money(gstLine.replace(/.*?GST\s+INCLUDED\s+IN\s+THE\s+TOTAL/i,""));if(tax!==null&&(amount===null||tax<=amount))gst=tax;}
 }
 // Read Bunnings totals from the actual labelled rows. PDF.js may
 // split headings and values into separate items or flatten the whole page.
 // A PowerPass savings amount must never become either total or GST.
 if(isBunnings){
   const matchValue=(label,stop)=>{const m=raw.match(label);if(!m)return null;const tail=raw.slice(m.index+m[0].length).split(stop)[0].slice(0,110);return money(tail);};
   const subtotal=matchValue(/\bSubTotal\s*:/i,/\b(?:Total|GST|Online Payment|PowerPass Savings)\b/i);
   const payment=matchValue(/\bOnline\s+Payment\b/i,/\b(?:CARD NO|Ref:|Rounding|Change|Savings)\b/i);
   const explicitTotal=matchValue(/(?:^|\n)\s*Total\b(?!\s+PowerPass)/i,/\b(?:GST INCLUDED|Online Payment|CARD NO|Rounding|Savings)\b/i);
   const gstMatch=raw.match(/\bGST\s+INCLUDED\s+IN\s+THE\s+TOTAL\b\s*[:=]?\s*(?:AUD\s*)?\$?\s*(\d[\d,]*\.\d{2})(?!\d)/i);
   const explicitGst=gstMatch?Number(gstMatch[1].replace(/,/g,"")):null;
   amount=explicitTotal??payment??subtotal;
   gst=explicitGst;
   if(gst!==null&&amount!==null&&Math.round(gst*100)>Math.round(amount/11*100)+1)gst=null;
   // If the PDF separates the GST label and figure, only accept the
   // exact 10% GST figure when it is also printed in the receipt.
   if(gst===null&&amount!==null){
     const expected=Math.round(amount/11*100)/100;
     const printed=[...raw.matchAll(/(?<![\\d.])(?:\\$\\s*)?(\\d+\\.\\d{2})(?!\\d)/g)].map(m=>Number(m[1]));
     if(printed.some(v=>Math.abs(v-expected)<0.005))gst=expected;
   }
   if(amount!==null&&gst!==null&&gst>amount)gst=null;
 }
 // Find the tax amount explicitly, avoiding "Total incl GST" (which is the invoice total).
 const taxRows=lines.map((line,i)=>({line,i})).filter(({line})=>/\b(?:gst|tax)\b/i.test(line)&&!/\b(?:total\s+(?:inc|incl|including)\s*gst|including\s+gst|gst\s+inclusive|inc\.?\s*gst)\b/i.test(line));
 for(const {line,i} of taxRows.reverse()){
   if(isBunnings)break;
   const prefix=/\b(?:gst(?:\s*(?:amount|total|payable|charged|included|10\s*%))?|tax\s*(?:amount|total|payable|charged))\b\s*[:=\-]*/i;
   const match=prefix.exec(line);if(!match)continue;
   const rest=line.slice(match.index+match[0].length);
   let candidate=money(rest);
   if(candidate===null&&i+1<lines.length&&/^(?:AUD\s*)?\$?\s*[\d,]+\.\d{2}\s*$/.test(lines[i+1]))candidate=money(lines[i+1]);
   if(candidate!==null&&candidate>=0&&(amount===null||candidate<=amount)){gst=candidate;break;}
 }
 // OCR sometimes puts the GST figure before its label on the same line.
 if(gst===null&&!isBunnings){for(const line of lines){const match=line.match(/(?:^|\s)(\$?\s*[\d,]+\.\d{2})\s+(?:GST|GST\s+AMOUNT|TAX\s+AMOUNT)\b/i);if(match){const candidate=money(match[1]);if(candidate!==null&&(amount===null||candidate<=amount)){gst=candidate;break;}}}}
 // For PDF summary tables, the heading and the numeric cell may be far apart
 // in text-reading order. Accept a 10% GST amount only if that exact number
 // is actually printed in the document and a GST heading is present.
 if(!isBunnings&&gst===null&&amount!==null&&/\bGST\b/i.test(raw)){
   const expected=Math.round(amount/11*100)/100;
   const values=[...raw.matchAll(/(?<![\d.])(?:AUD\s*)?\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})(?!\d)/gi)].map(m=>Number(m[1].replace(/,/g,"")));
   if(values.some(v=>Math.abs(v-expected)<0.005))gst=expected;
 }
 // Calculate only where the document explicitly confirms every item is taxed at 10%.
 const fullTaxable=/\b(?:all\s+items\s+(?:include|subject\s+to)\s+(?:10\s*%\s*)?gst|all\s+items\s+taxable\s+at\s+10\s*%|100\s*%\s+taxable\s+at\s+10\s*%)\b/i.test(raw);
 if(!isBunnings&&gst===null&&amount!==null&&fullTaxable)gst=Math.round(amount/11*100)/100;
 if(amount===null&&!isBunnings){const candidate=lines.filter(x=>/^\s*(?:AUD\s*)?\$?\s*[\d,]+\.\d{2}\s*$/i.test(x)).map(money).filter(x=>x!==null);if(candidate.length===1)amount=candidate[0];}
 // Prepaid invoices can show Invoice Total / Balance as $0.00 while
 // Deposit Amount contains the actual paid total. Cross-check against
 // merchandise subtotal plus printed GST; never use an unverified sum.
 if(gst!==null&&(amount===null||amount===0)){
   const printed=[...raw.matchAll(/(?<![\d.])(?:AUD\s*)?\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})(?!\d)/gi)]
     .map(m=>Number(m[1].replace(/,/g,""))).filter(Number.isFinite);
   const cents=x=>Math.round(x*100);
   const unique=[...new Set(printed.map(cents))];
   const gstCents=cents(gst);
   const matches=unique.filter(total=>total>gstCents&&unique.some(sub=>sub>0&&Math.abs(sub+gstCents-total)<=1));
   // Require a single supported total and evidence this is a prepaid invoice.
   if(matches.length===1&&/\b(?:prepay|prepaid|deposit|payment\s+terms)\b/i.test(raw)){
     amount=matches[0]/100;
   }
 }
 if(gst!==null&&amount!==null&&gst>amount)gst=null;
 // Date can be split into separate PDF text items; tolerate spaces around separators.
 const normalizedDates=raw.replace(/(\d{1,2})\s*([\/.-])\s*(\d{1,2})\s*\2\s*(20\d{2}|\d{2})/g,"$1/$3/$4");
 const dateMatch=normalizedDates.match(/\b([0-3]?\d)[\/.-]([01]?\d)[\/.-](20\d{2}|\d{2})\b/);
 let date=null;if(dateMatch){const y=dateMatch[3].length===2?"20"+dateMatch[3]:dateMatch[3],m=dateMatch[2].padStart(2,"0"),d=dateMatch[1].padStart(2,"0");const dt=new Date(y+"-"+m+"-"+d+"T00:00:00Z");if(!isNaN(dt)&&dt.getUTCDate()===Number(d)&&dt.getUTCMonth()+1===Number(m))date=y+"-"+m+"-"+d;}
 if(!date){
   const months={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
   const m=raw.match(/\\b([0-3]?\\d)\\s+([A-Za-z]{3,9})\\s+(20\\d{2})\\b/);
   if(m&&months[m[2].slice(0,3).toLowerCase()]){
     const month=String(months[m[2].slice(0,3).toLowerCase()]).padStart(2,"0"),day=m[1].padStart(2,"0");
     const d=new Date(m[3]+"-"+month+"-"+day+"T00:00:00Z");
     if(d.getUTCDate()===Number(day))date=m[3]+"-"+month+"-"+day;
   }
 }
 const supplierCandidates=lines.slice(0,24).filter(x=>/[a-z]{3}/i.test(x)&&!/(^.{0,12}\d{2,}|tax invoice|receipt|abn|gst|total|date|invoice|cash|visa|eftpos|thank you|www\.|http|customer|deliver|ship to|bill to|account|purchase order|reference|job no|phone|mobile|email|address|page \d|\b(?:SA|NSW|VIC|QLD|WA|TAS|ACT|NT)\s+\d{4}\b|\b(?:street|st|road|rd|avenue|ave|drive|dr|po box)\b)/i.test(x)&&x.length<=90);
 const poolSupplier=/\bpool\s*systems?\b/i.test(raw);
 const supplier=isBunnings?"Bunnings Warehouse":(poolSupplier?"Pool Systems":(supplierCandidates[0]||""));
 const warning=[!supplier?"Supplier not confidently identified.":"",amount===null?"Total amount not confidently identified.":"",gst===null?"GST not confidently identified.":""].filter(Boolean).join(" ");
 return {supplier:supplier.slice(0,200),receipt_date:date,amount,gst,warning};
}
app.post("/receipts/scan",(req,res)=>A(req,res,()=>receiptUpload.single("receipt")(req,res,async err=>{
 if(err)return res.status(400).json({error:"Invalid or oversized receipt"});
 const f=req.file;if(!f||!receiptTypes[f.mimetype])return res.status(400).json({error:"Unsupported receipt type"});
 try{
 let text="";
 if(f.mimetype==="application/pdf"){if(f.buffer.subarray(0,5).toString()!=="%PDF-")return res.status(400).json({error:"Invalid PDF"});try{const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs");const task=pdfjs.getDocument({data:new Uint8Array(f.buffer),useSystemFonts:true,disableFontFace:true,stopAtErrors:false});const doc=await task.promise;try{for(let i=1;i<=Math.min(doc.numPages,3);i++){const page=await doc.getPage(i);const content=await page.getTextContent();text+=content.items.map(x=>(x.str||"")+(x.hasEOL?"\\n":" ")).join("")+"\\n";
 // Add geometric reading order for PDFs with separate text objects.
 const positioned=content.items.filter(t=>t.str&&t.transform&&Number.isFinite(t.transform[4])&&Number.isFinite(t.transform[5])).map(t=>({s:t.str.trim(),x:t.transform[4],y:t.transform[5]})).filter(t=>t.s);
 const rows=[];
 for(const item of positioned.sort((a,b)=>b.y-a.y||a.x-b.x)){
   let row=rows.find(row=>Math.abs(row.y-item.y)<2.5);
   if(!row){row={y:item.y,items:[]};rows.push(row);}
   row.items.push(item);
 }
 text+=rows.sort((a,b)=>b.y-a.y).map(row=>row.items.sort((a,b)=>a.x-b.x).map(t=>t.s).join(" ")).join("\n")+"\n";
 // Preserve PDF column geometry: GST can be a table heading with its amount below.
 const items=content.items.filter(x=>x.str&&x.transform&&Number.isFinite(x.transform[4])&&Number.isFinite(x.transform[5])).map(x=>({str:x.str.trim(),x:x.transform[4],y:x.transform[5],w:x.width||0})).filter(x=>x.str);
 for(const heading of items.filter(x=>/^GST(?:\s*AMOUNT)?$/i.test(x.str))){
  const candidates=items.filter(x=>x.y<heading.y-2&&heading.y-x.y<85&&Math.abs((x.x+x.w/2)-(heading.x+heading.w/2))<Math.max(32,heading.w/2+12)&&/^\$?\s*[\d,]+\.\d{2}$/.test(x.str)).sort((a,b)=>b.y-a.y);
  if(candidates.length){text+="\nGST "+candidates[0].str+"\n";break;}
 }}}finally{await doc.destroy();}}catch(modernError){console.warn("Modern PDF extraction failed",modernError.message);try{const pdf=require("pdf-parse");const doc=await pdf(f.buffer,{max:3});text=doc.text||"";}catch(oldError){console.warn("Legacy PDF extraction failed",oldError.message);return res.json({warning:"This PDF could not be decoded automatically. Try a screenshot or photo of the receipt."});}}if(!text.trim()){try{const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs");const {createCanvas}=require("@napi-rs/canvas");const {createWorker}=require("tesseract.js");const doc=await pdfjs.getDocument({data:new Uint8Array(f.buffer),useSystemFonts:true,disableFontFace:true}).promise;const worker=await createWorker("eng");try{for(let i=1;i<=Math.min(doc.numPages,2);i++){const page=await doc.getPage(i),viewport=page.getViewport({scale:1.8}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),ctx=canvas.getContext("2d");await page.render({canvasContext:ctx,viewport}).promise;const result=await worker.recognize(canvas.toBuffer("image/png"));text+=(result.data.text||"")+"\n";}}finally{await worker.terminate();await doc.destroy();}}catch(ocrError){console.warn("PDF image OCR failed",ocrError.message);return res.json({warning:"Unable to scan PDF page images. Try a screenshot or photo of the receipt."});}}}
 else{const {createWorker}=require("tesseract.js");const worker=await createWorker("eng");try{const result=await worker.recognize(f.buffer);text=result.data.text||"";}finally{await worker.terminate();}}
 res.set("Cache-Control","no-store").json(parseReceiptText(text));
 }catch(e){console.error("receipt scan",e.message);res.status(503).json({error:"Scanner could not read this file. Enter details manually."});}
})));

app.get("/receipts",(req,res)=>A(req,res,async()=>{try{const search=String(req.query.q||"").slice(0,200),selected=String(req.query.invoice||"");const inv=(await Q("select record_key,payload from records where record_type='invoice' order by updated_at desc limit 1000")).rows.map(x=>({record_key:x.record_key,number:D(x.payload).Number||x.record_key,customer:D(x.payload).CustomerName||""}));const rows=(await Q("select id,supplier,receipt_date,amount,gst,notes,invoice_key,filename,created_at from receipts where ($1='' or supplier ilike '%'||$1||'%' or filename ilike '%'||$1||'%' or notes ilike '%'||$1||'%') and ($2='' or invoice_key=$2) order by created_at desc limit 500",[search,selected])).rows;const body=`<h1>Receipts</h1>${receiptForm(inv,selected)}<div class=c><h2>Receipt Register</h2><form method=get><input name=q placeholder="Search supplier, file or notes" value="${E(search)}"><button>Search</button></form><div class=scroll><table><tr><th>Date</th><th>Supplier</th><th>Amount</th><th>GST</th><th>Invoice</th><th>File</th></tr>${rows.map(x=>`<tr><td>${E(x.receipt_date?String(x.receipt_date).slice(0,10):"")}</td><td>${E(x.supplier)}</td><td>${x.amount==null?"":E("$"+Number(x.amount).toFixed(2))}</td><td>${x.gst==null?"":E("$"+Number(x.gst).toFixed(2))}</td><td>${x.invoice_key?`<a href="/invoice/view/${encodeURIComponent(x.invoice_key.slice(8))}">${E(x.invoice_key)}</a>`:"Unlinked"}</td><td><a href="/receipts/file/${x.id}">${E(x.filename)}</a></td></tr>`).join("")}</table></div></div>`;res.send(L("Receipts",body,req.session.user));}catch(e){console.error("receipts list",e);res.status(500).send("Receipt register unavailable")}}));
app.post("/receipts/upload",(req,res)=>A(req,res,()=>receiptUpload.single("receipt")(req,res,async err=>{if(err)return res.status(400).send("Receipt upload failed: file too large or invalid request");try{const f=req.file;if(!f||!receiptTypes[f.mimetype])return res.status(400).send("Use a PDF, JPEG, PNG or WebP receipt");const b=f.buffer;const valid=f.mimetype==="application/pdf"?b.subarray(0,5).toString()==="%PDF-":f.mimetype==="image/jpeg"?b[0]===255&&b[1]===216:f.mimetype==="image/png"?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP";if(!valid)return res.status(400).send("File content does not match its format");const supplier=String(req.body.supplier||"").trim().slice(0,200);if(!supplier)return res.status(400).send("Supplier required");const invoice=String(req.body.invoice_key||"");if(invoice&&!(await Q("select 1 from records where record_key=$1 and record_type='invoice'",[invoice])).rowCount)return res.status(400).send("Invoice not found");const amount=req.body.amount===""?null:Number(req.body.amount),gst=req.body.gst===""?null:Number(req.body.gst);if((amount!==null&&(!Number.isFinite(amount)||amount<0))||(gst!==null&&(!Number.isFinite(gst)||gst<0))||(amount!==null&&gst!==null&&Math.round(gst*100)>Math.round(amount/11*100)+1))return res.status(400).send("Invalid amount or GST: GST exceeds the Australian GST limit");let date=String(req.body.receipt_date||"").trim();const au=date.match(/^([0-3]?\d)\/([01]?\d)\/(\d{4})$/);if(au)date=au[3]+"-"+au[2].padStart(2,"0")+"-"+au[1].padStart(2,"0");if(date){const m=date.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return res.status(400).send("Invalid date. Use DD/MM/YYYY or YYYY-MM-DD.");const d=new Date(date+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.getUTCFullYear()!==Number(m[1])||d.getUTCMonth()+1!==Number(m[2])||d.getUTCDate()!==Number(m[3]))return res.status(400).send("Invalid calendar date");}await Q("insert into receipts(supplier,receipt_date,amount,gst,notes,invoice_key,filename,mime,file_data) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",[supplier,date||null,amount,gst,String(req.body.notes||"").slice(0,1000),invoice||null,f.originalname.slice(0,200),f.mimetype,b]);res.redirect(invoice?"/receipts?invoice="+encodeURIComponent(invoice):"/receipts");}catch(e){console.error("receipt upload",e);res.status(500).send("Receipt could not be saved")}})));
app.get("/receipts/file/:id",(req,res)=>A(req,res,async()=>{
 if(!/^\d+$/.test(req.params.id))return res.status(404).send("Receipt not found");
 try{
  const result=await Q("select filename,mime,file_data from receipts where id=$1",[req.params.id]);
  if(!result.rowCount)return res.status(404).send("Receipt not found");
  const file=result.rows[0];
  if(!file.file_data||!file.file_data.length)return res.status(404).send("Receipt file is missing from the database");
  const allowed=["application/pdf","image/jpeg","image/png","image/webp"];
  if(!allowed.includes(file.mime))return res.status(415).send("Unsupported receipt format");
  const safeName=String(file.filename||"receipt").replace(/[\r\n\\/]/g,"_").replace(/[^\x20-\x7e]/g,"_").replace(/["\\]/g,"_").slice(0,160)||"receipt";
  res.set("Cache-Control","private, no-store");
  res.set("X-Content-Type-Options","nosniff");
  res.set("Content-Disposition",'attachment; filename="'+safeName+'"');
  res.type(file.mime);
  res.send(file.file_data);
 }catch(e){console.error("receipt download",e);res.status(500).send("Receipt could not be opened")}
}));


const statementHash=x=>require("crypto").createHash("sha256").update(x).digest("hex");
const statementMoney=x=>Number(x).toLocaleString("en-AU",{style:"currency",currency:"AUD"});
async function statementGroups(){
 const rows=(await Q("select record_key,record_type,payload from records where record_type in ('invoice','payment','customer','statement_setting')")).rows;
 const groups=new Map(), payments=rows.filter(r=>r.record_type==="payment"&&!r.payload.Deleted).map(r=>D(r.payload)), customers=rows.filter(r=>r.record_type==="customer"&&!r.payload.Deleted).map(r=>D(r.payload));
 const settings=new Map(rows.filter(r=>r.record_type==="statement_setting").map(r=>[r.record_key,D(r.payload)]));
 const norm=x=>String(x||"").trim().toLowerCase(), emailOK=x=>/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(x);
 const cents=x=>Math.max(0,Math.round((Number(String(x??0).replace(/[$,]/g,""))||0)*100));
 const today=adelaideParts().date;
 for(const r of rows.filter(r=>r.record_type==="invoice"&&!r.payload.Deleted)){
  const v=D(r.payload), status=norm(v.Status), id=r.record_key.slice(8), number=String(v.Number||v.InvoiceNumber||id);
  if(v.Deleted||["paid","6","declined","cancelled","canceled","void","voided"].includes(status)||["paid","6"].includes(norm(v.PaymentStatus)))continue;
  const name=String(v.CustomerName||v.ClientName||"").trim();if(!name)continue;
  const matches=customers.filter(c=>norm(c.Name||c.CustomerName||c.CompanyName||c.DisplayName||c.ContactName)===norm(name));
  const invoiceEmail=norm(v.CustomerEmail), clientEmail=matches.length===1?norm(matches[0].Email||matches[0].EmailAddress):"";
  const email=emailOK(invoiceEmail)?invoiceEmail:emailOK(clientEmail)?clientEmail:"";
  const key=statementHash(norm(name)+"|"+email);
  const total=cents(v.Total??v.GrandTotal??v.TotalAmount);
  const linked=payments.filter(p=>!p.Deleted&&[p.InvoiceId,p.InvoiceID,p.InvoiceKey,p.InvoiceNumber,p.InvoiceNo].some(k=>k!=null&&String(k)!==""&&[id,r.record_key,number].includes(String(k))));
  const paid=Math.max(cents(v.AmountPaid??v.PaidAmount??v.TotalPaid),linked.reduce((sum,p)=>sum+cents(p.Amount??p.PaymentAmount??p.AmountPaid),0));
  const balance=Math.max(0,total-paid);
  if(!groups.has(key))groups.set(key,{key,name,email,items:[],total:0,paused:settings.get("statement-setting:"+key)?.Paused===true});
  const g=groups.get(key),issue=String(v.IssueDate||v.InvoiceDate||"").slice(0,10),due=String(v.DueDate||v.PaymentDueDate||issue).slice(0,10);
  g.items.push({id,number,issue,due,total:total/100,paid:Math.min(total,paid)/100,balance:balance/100,draft:["draft","0"].includes(status)&&!v.EmailSentUtc&&norm(v.EmailStatus)!=="sent",status:balance===0?"Awaiting paid confirmation":due&&due<today?"Overdue":"Unpaid"});g.total+=balance;
 }
 return [...groups.values()].map(g=>({...g,items:g.items.sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999")),total:g.total/100,today})).sort((a,b)=>a.name.localeCompare(b.name));
}
function statementAge(g){
 const buckets=[0,0,0,0,0];
 for(const i of g.items){const days=(Date.parse(g.today)-Date.parse(i.due))/86400000;const k=!Number.isFinite(days)?4:days<=0?0:days<=30?1:days<=60?2:3;buckets[k]+=i.balance;}
 return ["Current","1–30 days","31–60 days","61+ days","Due date unknown"].map((label,i)=>[label,buckets[i]]);
}
function statementPdf(g){return new Promise((resolve,reject)=>{
 const doc=new PDFDocument({size:"A4",margin:42,info:{Title:"Greenair Account Statement"}}), chunks=[];
 doc.on("data",c=>chunks.push(c));doc.on("error",reject);doc.on("end",()=>resolve(Buffer.concat(chunks)));
 doc.fillColor("#176b45").fontSize(25).font("Helvetica-Bold").text("GREENAIR").fontSize(18).text("Account Statement");doc.moveDown().fillColor("#222222").font("Helvetica").fontSize(11).text(g.name).text("Statement date: "+g.today).moveDown();
 for(const i of g.items){if(doc.y>690)doc.addPage();doc.font("Helvetica-Bold").text("Invoice "+i.number+"    |    Outstanding "+statementMoney(i.balance));doc.font("Helvetica").text("Issued: "+(i.issue||"Not recorded")+"   Due: "+(i.due||"Not recorded")).text("Invoice total: "+statementMoney(i.total)+"   Paid: "+statementMoney(i.paid)).moveDown(.7);}
 if(doc.y>625)doc.addPage();doc.moveDown().font("Helvetica-Bold").fontSize(15).text("Total outstanding: "+statementMoney(g.total)).fontSize(11).font("Helvetica").moveDown();
 for(const [label,amount] of statementAge(g))doc.text(label+": "+statementMoney(amount));doc.moveDown().text("Please refer to your original invoices for payment details. Thank you.");doc.end();
});}
// Private, expiring statement snapshots for customer email links.
app.get("/statements/shared/:token",async(req,res)=>{
 res.set("Cache-Control","no-store").set("Referrer-Policy","no-referrer").set("X-Robots-Tag","noindex, nofollow");
 if(!/^[a-f0-9]{64}$/.test(req.params.token))return res.status(404).send("Link unavailable");
 try{
  const key="statement-share:"+statementHash(req.params.token);
  const row=(await Q("select payload from records where record_key=$1 and record_type='statement_share' and (payload->>'ExpiresUtc')::timestamptz>now()",[key])).rows[0];
  if(!row)return res.status(404).send("Link expired or unavailable");
  res.type("pdf").set("Content-Disposition",'inline; filename="Greenair-Statement.pdf"').send(await statementPdf(row.payload.Statement));
 }catch(e){console.error("statement share",e.message);res.status(503).send("Statement unavailable");}
});
app.get("/statements",(req,res)=>A(req,res,async()=>{
 const groups=await statementGroups(),history=(await Q("select payload from records where record_type='statement_history' order by updated_at desc limit 100")).rows;
 const token=req.session.statementToken||(req.session.statementToken=require("crypto").randomBytes(24).toString("hex"));
 const notice=req.session.statementNotice;delete req.session.statementNotice;
 const cards=groups.map(g=>'<div class=c><h3>'+E(g.name)+'</h3><p>'+E(g.email||"No valid email")+' · '+g.items.length+' unmarked invoice(s) · <b>'+E(statementMoney(g.total))+'</b></p><div class=scroll><table><tr><th>Invoice</th><th>Due date</th><th>Status</th><th>Outstanding</th><th>Action</th></tr>'+g.items.map(i=>'<tr><td><a href="/invoice/view/'+encodeURIComponent(i.id)+'">'+E(i.number)+'</a></td><td>'+E(i.due||"Not recorded")+'</td><td>'+E(i.status+(i.draft?" (draft)":""))+'</td><td>'+E(statementMoney(i.balance))+'</td><td>'+(i.balance>0?'<a href="/invoice/payment/'+encodeURIComponent(i.id)+'">Record payment</a>':'<form method=post action="/statements/confirm-paid/'+encodeURIComponent(i.id)+'"><input type=hidden name=token value="'+token+'"><button>Mark paid</button></form>')+'</td></tr>').join("")+'</table></div><p><a href="/statements/'+g.key+'/pdf">Preview / download PDF</a></p><form method=post action="/statements/'+g.key+'"><input type=hidden name=token value="'+token+'"><input type=hidden name=action value=send><button type=submit style="cursor:pointer" '+(!g.email||!g.items.some(i=>i.balance>0)?"disabled":"")+'>Email statement</button><p><small>'+E(!g.email?"No valid client email":!g.items.some(i=>i.balance>0)?"No positive outstanding balance to email":"Opens your email app with a private statement link; review before sending")+'</small></p></form></div>').join("");
 res.send(L("Statements",'<h1>Client statements</h1>'+(notice?'<div class=c role="status"><b>'+E(notice)+'</b></div>':'')+'<div class=c>Manual statement emails via your email app<p>'+groups.length+' outstanding accounts · '+E(statementMoney(groups.reduce((a,g)=>a+g.total,0)))+'</p><p>All unmarked invoices remain visible, including drafts and zero-balance items awaiting confirmation. Paid and cancelled invoices are excluded. All positive outstanding balances, including invoices marked draft, are included in manually emailed statements. Zero-balance items are excluded. Review the statement before sending. Due date defaults to issue date, consistent with invoice view.</p></div>'+ (cards||"<p>No outstanding accounts.</p>")+'<h2>Recent send history</h2><div class=c>'+history.map(r=>{const v=D(r.payload);return '<p>'+E(v.Date)+' · '+E(v.Name)+' · '+E(v.Status)+' · '+E(statementMoney(v.Total))+'</p>'}).join("")+'</div>',req.session.user));
}));
app.get("/statements/:key/pdf",(req,res)=>A(req,res,async()=>{
 const g=(await statementGroups()).find(g=>g.key===req.params.key);if(!g)return res.sendStatus(404);
 res.type("pdf").set("Content-Disposition",'inline; filename="Greenair-Statement.pdf"').send(await statementPdf(g));
}));
app.post("/statements/confirm-paid/:id",(req,res)=>A(req,res,async()=>{
 if(!req.session.statementToken||req.body.token!==req.session.statementToken)return res.sendStatus(403);
 const key="invoice:"+req.params.id,r=(await Q("select payload from records where record_key=$1 and record_type=\'invoice\'",[key])).rows[0];if(!r)return res.sendStatus(404);
 const original=JSON.stringify(r.payload),outer=r.payload,v=D(outer),state=await invoicePaymentState(req.params.id,v);if(state.balance>0)return res.status(409).send("Record the remaining payment first.");
 v.Status="Paid";v.PaymentStatus="Paid";if(outer.Json!=null)outer.Json=typeof outer.Json==="string"?JSON.stringify(v):v;else Object.assign(outer,v);
 const updated=await Q("update records set payload=$2,updated_at=now() where record_key=$1 and payload=$3::jsonb",[key,outer,original]);if(!updated.rowCount)return res.status(409).send("Invoice changed; refresh and try again.");
 res.redirect("/statements");
}));
app.post("/statements/:key",(req,res)=>A(req,res,async()=>{
 if(!req.session.statementToken||req.body.token!==req.session.statementToken)return res.sendStatus(403);
 if(req.body.action!=="send")return res.sendStatus(400);
 const original=(await statementGroups()).find(g=>g.key===req.params.key);if(!original)return res.sendStatus(404);
 const g={...original,items:original.items.filter(i=>i.balance>0)};g.total=g.items.reduce((sum,i)=>sum+i.balance,0);
 if(!g.email||!g.items.length)return res.status(400).send(L("Email statement",'<div class=c>No valid email or eligible outstanding invoices. <a href="/statements">Back</a></div>',req.session.user));
 try{
  const token=require("crypto").randomBytes(32).toString("hex"),key="statement-share:"+statementHash(token);
  const snapshot={name:g.name,today:g.today,total:g.total,items:g.items.map(({number,issue,due,total,paid,balance})=>({number,issue,due,total,paid,balance}))};
  await Q("insert into records(record_key,record_type,payload) values($1,'statement_share',$2)",[key,{ExpiresUtc:new Date(Date.now()+30*86400000).toISOString(),Statement:snapshot}]);
  const view="https://greenair-invoice-v25-staging.onrender.com/statements/shared/"+token;
  const subject="Greenair Account Statement - "+g.today;
  const body=["Hi "+g.name+",","","Your Greenair account statement is available here:",view,"","Total outstanding: "+statementMoney(g.total),"This link expires in 30 days.","","Thank you,","Greenair"].join(String.fromCharCode(13,10));
  const mailto="mailto:"+encodeURIComponent(g.email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
  const html='<h1>Email statement</h1><div class=c><p>To: '+E(g.email)+'</p>'+(g.items.some(i=>i.draft)?'<p><b>Review before sending:</b> This statement includes invoices marked draft.</p>':'')+'<p>Outstanding: '+E(statementMoney(g.total))+'</p><p>The email draft includes a private statement PDF link which expires in 30 days.</p><p><a href="'+E(mailto)+'">Open email app with statement link</a></p><p><a href="'+E(view)+'" target="_blank" rel="noopener noreferrer">Test customer statement link</a></p><p><a href="/statements">Back to statements</a></p><small>No email is sent until you press Send in your email app.</small></div>';
  res.set("Cache-Control","no-store").set("Referrer-Policy","no-referrer").send(L("Email statement",html,req.session.user));
 }catch(e){console.error("statement email draft",e.message);res.status(503).send(L("Email error",'<div class=c>Could not prepare the statement email. <a href="/statements">Back</a></div>',req.session.user));}
}));


const employeeAdmin=async(req,res,next)=>{if(!req.session.user)return res.redirect("/login");const u=(await Q("select role from app_users where email=$1",[req.session.user.email])).rows[0];if(u?.role!=="admin")return res.sendStatus(403);res.set("Cache-Control","no-store");next();};
const employeeEmailValid=x=>typeof x==="string"&&x.length<=254&&(x===""||/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(x));
const employeeDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const employeeNum=(x,max)=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=max;
const employeePayFields=b=>(b.rate===""||employeeNum(b.rate,10000))&&employeeNum(b.loading,100);
const employeeRateInput=e=>'<p>Hourly pay ($) <input name=rate type=number min=0 max=10000 step=.01 value="'+E(e.hourly_rate??"")+'"> Annual leave loading (%) <input name=loading type=number min=0 max=100 step=.01 required value="'+E(e.leave_loading??17.5)+'"></p>';
function employeeLeavePay(e,hours){if(!hours)return ["Annual leave pay: $0.00","Annual leave loading: $0.00","Total annual leave pay: $0.00"];if(e.hourly_rate==null)return ["Annual leave pay: hourly rate not configured"];const rate=Number(e.hourly_rate),pct=Number(e.leave_loading),base=Math.round(hours*rate*100+1e-8),loading=Math.round(hours*rate*pct+1e-8);return ["Ordinary annual leave pay: $"+(base/100).toFixed(2),"Annual leave loading ("+pct+"%): $"+(loading/100).toFixed(2),"Total annual leave pay: $"+((base+loading)/100).toFixed(2)];}
function employeeLeavePayPdf(doc,e,hours){doc.moveDown().font("Helvetica-Bold").fontSize(12).text("Annual leave payment estimate");doc.font("Helvetica").fontSize(10);for(const line of employeeLeavePay(e,hours))doc.text(line);doc.text("Based on current configured rate; verify historical rates and applicable award before payroll.");}
const employeeToday=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Adelaide",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};
app.use("/employees",employeeAdmin);

app.get("/employees/archived",async(req,res)=>{
 const rows=(await Q("select id,name,archived_at from ga_employees where archived_at is not null order by name")).rows;
 const csrf=req.session.employeeCsrf||(req.session.employeeCsrf=require("crypto").randomBytes(32).toString("hex"));
 const today=employeeToday(),from=new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10);
 const body='<h1>Archived employees</h1><p>Employees removed from the active list. Historical leave records are retained.</p><p><a href="/employees">Back to employees</a></p>'+ (rows.length?rows.map(e=>'<div class=c><h2>'+E(e.name)+'</h2><p>Archived: '+E(new Date(e.archived_at).toISOString().slice(0,10))+'</p><form method=post action="/employees/'+e.id+'/restore"><input type=hidden name=csrf value="'+E(csrf)+'"><button>Restore employee</button></form><h3>Historical leave statement</h3><form method=get target="_blank" action="/employees/'+e.id+'/leave.pdf"><p>From <input type=date name=from required value="'+E(from)+'"> To <input type=date name=to required value="'+E(today)+'"> <button>Print PDF</button></p></form></div>').join(""):'<div class=c>No archived employees.</div>');
 res.send(L("Archived employees",body,req.session.user));
});
app.get("/employees/:id/delete",async(req,res)=>{
 if(!/^\d+$/.test(req.params.id))return res.sendStatus(400);
 const e=(await Q("select name from ga_employees where id=$1 and archived_at is null",[req.params.id])).rows[0];if(!e)return res.sendStatus(404);
 const csrf=req.session.employeeCsrf||(req.session.employeeCsrf=require("crypto").randomBytes(32).toString("hex"));
 res.send(L("Delete employee",'<div class=c><h1>Delete employee</h1><p>Remove <b>'+E(e.name)+'</b> from the active employee list?</p><p>Leave history, balances and bookings will be retained in the archive. You can restore this employee later. This does not cancel leave or process a termination.</p><form method=post action="/employees/'+E(req.params.id)+'/delete"><input type=hidden name=csrf value="'+E(csrf)+'"><button style="background:#a52b2b">Confirm delete</button></form><p><a href="/employees">Cancel</a></p></div>',req.session.user));
});
app.post("/employees/:id/delete",async(req,res)=>{
 if(!req.session.employeeCsrf||req.body.csrf!==req.session.employeeCsrf)return res.sendStatus(403);
 if(!/^\d+$/.test(req.params.id))return res.sendStatus(400);
 const result=await Q("update ga_employees set archived_at=now() where id=$1 and archived_at is null returning name",[req.params.id]);
 if(!result.rowCount)return res.status(404).send(L("Employee not found",'<div class=c>Employee is already archived or does not exist. <a href="/employees">Return to employees</a></div>',req.session.user));
 res.redirect(303,"/employees?removed=1");
});
app.post("/employees/:id/restore",async(req,res)=>{
 if(!req.session.employeeCsrf||req.body.csrf!==req.session.employeeCsrf)return res.sendStatus(403);
 if(!/^\d+$/.test(req.params.id))return res.sendStatus(400);
 await Q("update ga_employees set archived_at=null where id=$1",[req.params.id]);res.redirect("/employees");
});
app.post("/employees/:id/:action",async(req,res,next)=>{
 if(!["edit","leave","book","cancel-booking","leave-email"].includes(req.params.action)||!/^\d+$/.test(req.params.id))return next();
 const e=(await Q("select archived_at from ga_employees where id=$1",[req.params.id])).rows[0];if(e?.archived_at)return res.status(409).send("Restore this employee before making changes.");next();
});

app.get("/employees",async(req,res)=>{
 const rows=(await Q("select *,start_date::text as start_day,balance_date::text as balance_day from ga_employees where archived_at is null order by name")).rows;
 const csrf=req.session.employeeCsrf||(req.session.employeeCsrf=require("crypto").randomBytes(32).toString("hex"));
 const today=employeeToday();
 let body='<h1>Employees</h1><p><a href="/employees/archived">Archived employees</a></p>'+(req.query.removed==="1"?'<div class=c style="color:#176b45">Employee removed successfully. Historical records are in Archived employees.</div>':'');
 for(const e of rows){
 const leave=(await Q("select *,leave_date::text as day from ga_employee_leave where employee_id=$1 order by leave_date desc,id desc",[e.id])).rows;
 const confirmed=!!e.balance_day;const weeks=confirmed?Math.max(0,(Date.parse(today)-Date.parse(e.balance_day))/604800000):0;
 const used=k=>leave.filter(l=>l.kind===k&&l.day>=e.balance_day&&l.day<=today).reduce((a,l)=>a+Number(l.hours),0);
 const balance=(k,opening,rate)=>confirmed?(Number(opening)+weeks*Number(e.weekly_hours)*rate-used(k)).toFixed(2)+" hrs":"Unconfirmed";
 const token='<input type=hidden name=csrf value="'+E(csrf)+'">';
 const future=leave.filter(l=>l.day>today), booked=future.filter(l=>l.kind==="annual").reduce((n,l)=>n+Number(l.hours),0);
 const available=confirmed?Number(e.annual_open)+weeks*Number(e.weekly_hours)*4/52-used("annual")-booked:null;
 const groups=leave.filter(l=>l.booking_id).reduce((a,l)=>{(a[l.booking_id]??=[]).push(l);return a;},{});
 const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
 const bookingHtml='<div style="border:1px solid #c4d9ca;border-radius:12px;padding:16px;margin:20px 0;background:#f4faf5"><h3 style="margin-top:0">Annual leave</h3><div class=g><div><small>Total accrued balance</small><div class=m>'+E(balance("annual",e.annual_open,4/52))+'</div></div><div><small>Booked leave deduction</small><div class=m>'+E(booked.toFixed(2))+' hrs</div></div><div><small>Available annual leave</small><div class=m style="color:#176b45">'+E(available===null?"Unconfirmed":available.toFixed(2)+" hrs")+'</div></div></div><form method=post action="/employees/'+e.id+'/book">'+token+'<input type=hidden name=weekends value=1><input type=hidden name=hours value="'+E((Number(e.weekly_hours)/5).toFixed(2))+'"><div class=g style="margin-top:14px"><label>Start annual leave<br><input type=date name=from required min="'+E(e.balance_day||e.start_day||"1900-01-01")+'" value="'+E(today)+'"></label><label>End annual leave<br><input type=date name=to required min="'+E(e.balance_day||e.start_day||"1900-01-01")+'" value="'+E(today)+'"></label></div><p><small>Weekends excluded. '+E((Number(e.weekly_hours)/5).toFixed(2))+' hours per working day. Confirmed dates automatically update available leave and pay run PDFs.</small></p><details><summary>Exclude public holidays / non-working days</summary><p><input name=exclude placeholder="YYYY-MM-DD, YYYY-MM-DD" style="width:90%"></p></details><p><button>Calculate &amp; save annual leave</button></p></form><h3>Annual leave bookings</h3>'+Object.entries(groups).map(([id,items])=>'<div style="padding:10px 0;border-top:1px solid #c4d9ca"><b>'+E(items[items.length-1].day)+' to '+E(items[0].day)+'</b> · '+E(items.reduce((n,l)=>n+Number(l.hours),0).toFixed(2))+' hrs · '+E(employeeLeavePay(e,items.reduce((n,l)=>n+Number(l.hours),0)).slice(-1)[0])+' <a target="_blank" href="/employees/'+e.id+'/booking/'+id+'/pdf">Print annual leave PDF</a> · <a href="/employees/'+e.id+'/booking/'+id+'/email">Email PDF</a>'+(items.some(l=>l.day>today)?'<form method=post action="/employees/'+e.id+'/cancel-booking" style="display:inline-block;margin-left:8px">'+token+'<input type=hidden name=booking value="'+E(id)+'"><button>Cancel future days</button></form>':'')+'</div>').join("")+'</div>';

 body+='<div class=c><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><h2>'+E(e.name)+'</h2><form method=post action="/employees/'+e.id+'/delete" onsubmit="return confirm(\'Remove this employee from the active list? Their records will be archived.\')">'+token+'<button type=submit style="background:#a52b2b">Delete employee</button></form></div><p>'+E(e.position)+' · '+E(e.weekly_hours)+' hrs/week</p><p>Email: '+E(e.email||"Not set")+'</p><p>Hourly pay: '+E(e.hourly_rate==null?"Not set":"$"+Number(e.hourly_rate).toFixed(2))+' · Annual leave loading: '+E(e.leave_loading)+'%</p><div class=g><div><small>Current annual leave remaining</small><div class=m style="color:#176b45">'+E(available===null?"Unconfirmed":available.toFixed(2)+" hrs")+'</div><small>Includes deductions for confirmed bookings</small></div><div><small>Personal / sick leave</small><div class=m>'+E(balance("personal",e.personal_open,2/52))+'</div></div></div><p><small>Estimated accrual for continuous ordinary paid service. Opening balance is at start of balance date; unpaid absences or changes to hours require reconciliation.</small></p><details><summary>Edit employee / opening balances</summary><form method=post action="/employees/'+e.id+'/edit">'+token+'<p>Name <input name=name required value="'+E(e.name)+'"> Position <input name=position value="'+E(e.position)+'"></p><p>Email <input type=email name=email maxlength=254 value="'+E(e.email||"")+'" placeholder="Employee email address"></p><p>Ordinary weekly hours <input name=weekly type=number min=0 max=38 step=.01 required value="'+E(e.weekly_hours)+'"> Start date <input name=start type=date value="'+E(e.start_day||"")+'"></p><p>Opening balance date <input name=baseline type=date value="'+E(e.balance_day||"")+'"> Annual hours <input name=annual type=number step=.01 min=0 value="'+E(e.annual_open)+'"> Personal hours <input name=personal type=number step=.01 min=0 value="'+E(e.personal_open)+'"></p>'+employeeRateInput(e)+'<button>Save employee</button></form></details><h3>Pay run PDF</h3><form method=get target="_blank" action="/employees/'+e.id+'/leave.pdf"><p>Period start <input type=date name=from required value="'+E(new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10))+'"> Period end <input type=date name=to required value="'+E(today)+'"> <button>Print leave PDF</button> <button formaction="/employees/'+e.id+'/leave-email" formtarget="_self">Email leave PDF</button></p></form><h3>Record sick leave</h3><form method=post action="/employees/'+e.id+'/leave">'+token+'<input type=hidden name=kind value=personal><p> <input name=day type=date required max="'+E(today)+'"> <input name=hours type=number min=.01 max=24 step=.01 placeholder="Hours" required> <button>Record</button></p></form>'+bookingHtml+'<h3>Leave history</h3><div class=scroll><table><tr><th>Date</th><th>Type</th><th>Hours</th></tr>'+leave.filter(l=>l.day<=today).map(l=>'<tr><td>'+E(l.day)+'</td><td>'+E(l.kind)+'</td><td>'+E(l.hours)+'</td></tr>').join("")+'</table></div></div>';
 }
 body+='<div class=c><h2>Add employee</h2><form method=post action="/employees/add"><input type=hidden name=csrf value="'+E(csrf)+'"><p><input name=name placeholder="Full name" required> <input name=position placeholder="Position"></p><p><input type=email name=email maxlength=254 placeholder="Employee email address"></p><p><input name=weekly type=number min=0 max=38 step=.01 value=38 required> ordinary hours/week</p>'+employeeRateInput({})+'<button>Add employee</button></form></div>';
 res.send(L("Employees",body,req.session.user));
});


function employeeEmailGuard(req,res,next){if(!req.session.employeeCsrf||req.body.csrf!==req.session.employeeCsrf)return res.sendStatus(403);req.employeeSend=true;next();}
function employeePdfOutput(req,res,doc,e,filename,subject){
 if(!req.employeeSend){res.type("pdf").set("Content-Disposition",'inline; filename="'+filename+'"');doc.pipe(res);return async()=>{};}
 const chunks=[];const done=new Promise((resolve,reject)=>{doc.on("data",x=>chunks.push(x));doc.once("end",()=>resolve(Buffer.concat(chunks)));doc.once("error",reject);});
 return async()=>{const pdf=await done;if(!e.email||!employeeEmailValid(e.email)||req.body.recipient!==e.email)return res.status(409).send("Employee email is missing or changed. Reopen the email preview.");if(!maintMailReady())return res.status(503).send(L("Email unavailable",'<div class=c>Email delivery is not configured. Print the PDF and attach it manually. <a href="/employees">Back</a></div>',req.session.user));
 try{const result=await maintEmail(e.email,"Greenair - "+subject,"Hi "+e.name+",\n\nPlease find your leave statement attached.\n\nRegards,\nGreenair",[{filename,content:pdf,contentType:"application/pdf"}]);if(!result.accepted?.length)throw Error("Recipient not accepted");res.send(L("Email submitted",'<div class=c><h1>Email submitted</h1><p>Mail server accepted the message for '+E(e.email)+'.</p><a href="/employees">Back to employees</a></div>',req.session.user));}catch(err){console.error("employee email delivery failed",err.code||"send failed");res.status(502).send(L("Email failed",'<div class=c>Email could not be sent. Check mail configuration or print and attach manually. <a href="/employees">Back</a></div>',req.session.user));}};
}
async function employeeEmailPreview(req,res){
 if(!/^\d+$/.test(req.params.id))return res.sendStatus(400);
 const e=(await Q("select name,email from ga_employees where id=$1",[req.params.id])).rows[0];if(!e)return res.sendStatus(404);
 if(!e.email||!employeeEmailValid(e.email))return res.send(L("Employee email",'<div class=c><h1>Add employee email first</h1><p>Open Edit employee / opening balances to enter the email address.</p><a href="/employees">Back</a></div>',req.session.user));
 const booking=req.params.booking;let fields={},pdf;
 if(booking){if(!/^\d+$/.test(booking))return res.sendStatus(400);pdf="/employees/"+req.params.id+"/booking/"+booking+"/pdf";}
 else{const {from,to}=req.query;if(!employeeDate(from)||!employeeDate(to)||from>to)return res.sendStatus(400);fields={from,to};pdf="/employees/"+req.params.id+"/leave.pdf?from="+encodeURIComponent(from)+"&to="+encodeURIComponent(to);}
 const csrf=req.session.employeeCsrf||(req.session.employeeCsrf=require("crypto").randomBytes(32).toString("hex"));
 const hidden=Object.entries({...fields,csrf,recipient:e.email}).map(([k,v])=>'<input type=hidden name="'+E(k)+'" value="'+E(v)+'">').join("");
 res.send(L("Email employee PDF",'<div class=c><h1>Email employee PDF</h1><p>Employee: '+E(e.name)+'</p><p>To: '+E(e.email)+'</p><p><a target="_blank" href="'+E(pdf)+'">Preview PDF attachment</a></p><form method=post>'+hidden+'<button>Send email with PDF</button></form><p><a href="/employees">Cancel</a></p></div>',req.session.user));
}
app.get("/employees/:id/leave-email",employeeEmailPreview);
app.get("/employees/:id/booking/:booking/email",employeeEmailPreview);

async function employeePayPdf(req,res){
 const {from,to}=req.method==="POST"?req.body:req.query;
 if(!/^\d+$/.test(req.params.id)||!employeeDate(from)||!employeeDate(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>366||(Date.parse(to)-Date.parse(employeeToday()))/86400000>366)return res.status(400).send("Select a valid pay period of up to 366 days, ending no more than one year ahead.");
 const e=(await Q("select *,start_date::text as start_day,balance_date::text as balance_day from ga_employees where id=$1",[req.params.id])).rows[0];if(!e)return res.sendStatus(404);
 const leave=(await Q("select kind,leave_date::text as day,hours from ga_employee_leave where employee_id=$1 and leave_date<=$2 order by leave_date,id",[e.id,to])).rows;
 const dayAfter=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
 const fmt=d=>d?d.split("-").reverse().join("/"):"Not confirmed";
 const sum=(kind,start,end)=>leave.filter(l=>l.kind===kind&&l.day>=start&&l.day<end).reduce((n,l)=>n+Number(l.hours),0);
 const valid=e.balance_day&&from>=e.balance_day;
 const accrued=(start,end,rate)=>Math.max(0,Date.parse(end)-Date.parse(start))/604800000*Number(e.weekly_hours)*rate;
 const end=dayAfter(to);
 const values=(kind,opening,rate)=>{const taken=sum(kind,from,end);if(!valid)return ["Unconfirmed","Unconfirmed",taken.toFixed(2),"Unconfirmed"];const start=Number(opening)+accrued(e.balance_day,from,rate)-sum(kind,e.balance_day,from);const earned=accrued(from,end,rate);return [start,earned,taken,start+earned-taken].map(x=>x.toFixed(2));};
 const annual=values("annual",e.annual_open,4/52),personal=values("personal",e.personal_open,2/52);
 const doc=new PDFDocument({size:"A4",margin:48,info:{Title:"Greenair Pay Run Leave Statement"}});
 const finish=employeePdfOutput(req,res,doc,e,"Greenair-Leave-"+to+".pdf","Pay run leave statement");
 doc.fillColor("#176b45").font("Helvetica-Bold").fontSize(28).text("GREENAIR");doc.fillColor("#17221c").fontSize(19).text(to>employeeToday()?"Projected pay run leave statement":"Pay run leave statement");doc.moveDown();
 doc.font("Helvetica").fontSize(11).text("Employee: "+e.name).text("Position: "+e.position).text("Employment start: "+fmt(e.start_day)).text("Ordinary hours per week: "+e.weekly_hours).text("Pay period: "+fmt(from)+" to "+fmt(to)).text("Generated: "+fmt(employeeToday()));doc.moveDown(1.5);
 const xs=[48,285,420],heads=["Leave movement (hours)","Annual leave","Personal / sick"];
 let y=doc.y;doc.rect(48,y,499,30).fill("#176b45");doc.fillColor("white").font("Helvetica-Bold").fontSize(10);heads.forEach((h,i)=>doc.text(h,xs[i]+5,y+10,{width:i===0?230:125}));y+=30;
 ["Opening balance","Accrued this pay period","Leave taken this pay period","Closing balance"].forEach((label,i)=>{doc.rect(48,y,499,32).fill(i===3?"#e1eee3":i%2?"#f3f6f4":"#ffffff");doc.fillColor("#17221c").font(i===3?"Helvetica-Bold":"Helvetica");[label,annual[i],personal[i]].forEach((v,j)=>doc.text(v,xs[j]+5,y+10,{width:j===0?230:125}));y+=32;});
 doc.y=y+24;doc.font("Helvetica-Bold").fontSize(12).text("Leave recorded this period");doc.moveDown(.5);doc.font("Helvetica").fontSize(10);
 const items=leave.filter(l=>l.day>=from&&l.day<=to);if(!items.length)doc.text("No leave recorded.");else for(const l of items)doc.text(fmt(l.day)+"    "+(l.kind==="annual"?"Annual leave":"Personal / sick leave")+"    "+Number(l.hours).toFixed(2)+" hrs");
 employeeLeavePayPdf(doc,e,sum("annual",from,end));
 doc.moveDown(1.5).fontSize(9).fillColor("#53645a").text("Balances are estimated from ordinary paid service and recorded leave. Closing balance includes the final day of the pay period. Reconcile unpaid absences and changes to ordinary hours. This statement supplements, but is not, a statutory payslip.");
 if(to>employeeToday())doc.text("Projection only: includes anticipated accrual and currently booked leave through the selected period end. Actual balances may change.");if(!valid)doc.text("Opening balance is not confirmed for this period.");doc.end();await finish();
}
app.get("/employees/:id/leave.pdf",employeePayPdf);
app.post("/employees/:id/leave-email",employeeEmailGuard,employeePayPdf);



async function employeeAvailable(e,today){
 if(!e.balance_day)return null;
 const used=(await Q("select coalesce(sum(hours),0) as total from ga_employee_leave where employee_id=$1 and kind='annual' and (leave_date >= $2 or leave_date > $3)",[e.id,e.balance_day,today])).rows[0].total;
 return Number(e.annual_open)+Math.max(0,Date.parse(today)-Date.parse(e.balance_day))/604800000*Number(e.weekly_hours)*4/52-Number(used);
}
async function employeeBookingPdf(req,res){
 if(!/^\d+$/.test(req.params.id)||!/^\d+$/.test(req.params.booking))return res.sendStatus(400);
 const e=(await Q("select *,balance_date::text as balance_day from ga_employees where id=$1",[req.params.id])).rows[0];if(!e)return res.sendStatus(404);
 const items=(await Q("select leave_date::text as day,hours from ga_employee_leave where employee_id=$1 and booking_id=$2 and kind='annual' order by leave_date",[e.id,req.params.booking])).rows;if(!items.length)return res.sendStatus(404);
 const today=employeeToday(),total=items.reduce((n,l)=>n+Number(l.hours),0),future=items.filter(l=>l.day>today).reduce((n,l)=>n+Number(l.hours),0),available=await employeeAvailable(e,today);
 const fmt=d=>d.split("-").reverse().join("/");
 const doc=new PDFDocument({size:"A4",margin:48,info:{Title:"Greenair Annual Leave Booking"}});
 const finish=employeePdfOutput(req,res,doc,e,"Greenair-Annual-Leave-"+items[0].day+".pdf","Annual leave booking");
 doc.font("Helvetica-Bold").fontSize(28).fillColor("#176b45").text("GREENAIR");doc.fontSize(20).fillColor("#17221c").text("Annual leave booking");doc.moveDown();
 doc.font("Helvetica").fontSize(12).text("Employee: "+e.name).text("Position: "+e.position).text("Start annual leave: "+fmt(items[0].day)).text("End annual leave: "+fmt(items[items.length-1].day)).text("Working days: "+items.length).text("Total hours for this booking: "+total.toFixed(2));doc.moveDown();
 doc.text("Future hours reserved for this booking: "+future.toFixed(2)).text("Available annual leave after all bookings: "+(available===null?"Unconfirmed":available.toFixed(2)+" hrs")).text("Balance as at: "+fmt(today));
 employeeLeavePayPdf(doc,e,total);
 doc.moveDown().font("Helvetica-Bold").text("Booked working dates");doc.font("Helvetica").fontSize(10);for(const l of items)doc.text(fmt(l.day)+"    "+Number(l.hours).toFixed(2)+" hrs");
 doc.moveDown().fontSize(9).fillColor("#53645a").text("Available balance includes future reservations and is calculated at print time. Actual accrued leave is reduced only as leave dates occur. Dates shown are the first and last booked working days.");doc.end();await finish();
}
app.get("/employees/:id/booking/:booking/pdf",employeeBookingPdf);
app.post("/employees/:id/booking/:booking/email",employeeEmailGuard,employeeBookingPdf);

function employeeBookingDays(b,today){
 if(!employeeDate(b.from)||!employeeDate(b.to)||b.to<b.from||!employeeNum(b.hours,24)||Number(b.hours)<=0)return null;
 const n=(Date.parse(b.to)-Date.parse(b.from))/86400000+1;if(n>366)return null;
 if(typeof b.exclude!=="string"&&b.exclude!=null)return null;
 const exclusions=(b.exclude||"").split(",").map(x=>x.trim()).filter(Boolean);if(exclusions.some(x=>!employeeDate(x)||x<b.from||x>b.to))return null;
 const days=[];for(let i=0;i<n;i++){const d=new Date(Date.parse(b.from)+i*86400000),day=d.toISOString().slice(0,10);if(b.weekends==="1"&&[0,6].includes(d.getUTCDay()))continue;if(exclusions.includes(day))continue;days.push(day);}
 return days.length?days:null;
}
app.post("/employees/:id/book",async(req,res)=>{
 const b=req.body;if(!req.session.employeeCsrf||b.csrf!==req.session.employeeCsrf)return res.sendStatus(403);
 const days=employeeBookingDays(b,employeeToday());if(!/^\d+$/.test(req.params.id)||!days)return res.status(400).send("Select valid working dates, exclusions and daily hours.");
 const e=(await Q("select *,start_date::text as start_day,balance_date::text as balance_day from ga_employees where id=$1",[req.params.id])).rows[0];if(!e)return res.sendStatus(404);if((e.start_day&&days[0]<e.start_day)||(e.balance_day&&days[0]<e.balance_day))return res.status(400).send("Leave cannot be entered before the employee start or opening balance date.");
 if(b.confirm!=="1"){const current=await employeeAvailable(e,employeeToday());const amount=days.length*Number(b.hours);const summary='<p>Available before booking: '+E(current===null?"Unconfirmed":current.toFixed(2)+" hrs")+'</p><p>Annual leave deduction: '+E(amount.toFixed(2))+' hrs</p><p><b>Available after booking: '+E(current===null?"Unconfirmed":(current-amount).toFixed(2)+" hrs")+'</b></p>'+(current!==null&&current<amount?'<p style="color:#a33">Warning: booking exceeds current available balance.</p>':'');const hidden=Object.entries({csrf:b.csrf,from:b.from,to:b.to,weekends:b.weekends==="1"?"1":"0",exclude:b.exclude||"",hours:b.hours,confirm:"1"}).map(([k,v])=>'<input type=hidden name="'+E(k)+'" value="'+E(v)+'">').join("");return res.send(L("Review annual leave",'<div class=c><h1>Review annual leave</h1><h2>'+E(e.name)+'</h2><p>'+days.length+' working days · '+E((days.length*Number(b.hours)).toFixed(2))+' hours</p>'+summary+'<p>'+days.map(E).join("<br>")+'</p><p>Check all public holidays are excluded before confirming.</p><form method=post>'+hidden+'<button>Confirm booking</button></form><p><a href="/employees">Cancel</a></p></div>',req.session.user));}
 const c=await pool.connect();try{await c.query("begin");await c.query("select id from ga_employees where id=$1 for update",[req.params.id]);const overlap=await c.query("select 1 from ga_employee_leave where employee_id=$1 and leave_date=any($2::date[])",[req.params.id,days]);if(overlap.rowCount){await c.query("rollback");return res.status(409).send("One or more selected dates already have leave recorded. No booking saved.");}
 const id=(await c.query("insert into ga_employee_bookings(employee_id) values($1) returning id",[req.params.id])).rows[0].id;
 await c.query("insert into ga_employee_leave(employee_id,kind,leave_date,hours,booking_id) select $1,'annual',d,$3,$4 from unnest($2::date[]) d",[req.params.id,days,Number(b.hours),id]);const remainingRaw=(await c.query("select coalesce(sum(hours),0) as total from ga_employee_leave where employee_id=$1 and kind='annual' and leave_date >= $2",[e.id,e.balance_day||"1900-01-01"])).rows[0].total;const remaining=e.balance_day?Number(e.annual_open)+Math.max(0,(Date.parse(employeeToday())-Date.parse(e.balance_day))/604800000)*Number(e.weekly_hours)*4/52-Number(remainingRaw):null;await c.query("commit");res.send(L("Annual leave saved",'<div class=c><h1>Annual leave saved</h1><p>Annual leave saved automatically and deducted from available hours. No separate leave entry is needed.</p><div class=g><div><small>Hours deducted</small><div class=m>'+E((days.length*Number(b.hours)).toFixed(2))+' hrs</div></div><div><small>Current annual leave remaining</small><div class=m style="color:#176b45">'+E(remaining===null?"Unconfirmed":remaining.toFixed(2)+" hrs")+'</div></div></div><p><a target="_blank" href="/employees/'+E(req.params.id)+'/booking/'+E(id)+'/pdf"><button>Print annual leave PDF</button></a></p><a href="/employees">Back to employees</a></div>',req.session.user));
 }catch(err){await c.query("rollback");throw err;}finally{c.release();}
});
app.post("/employees/:id/cancel-booking",async(req,res)=>{
 const b=req.body;if(!req.session.employeeCsrf||b.csrf!==req.session.employeeCsrf)return res.sendStatus(403);
 if(!/^\d+$/.test(req.params.id)||typeof b.booking!=="string"||!/^\d+$/.test(b.booking))return res.sendStatus(400);
 await Q("delete from ga_employee_leave where employee_id=$1 and booking_id=$2 and leave_date>$3",[req.params.id,b.booking,employeeToday()]);res.redirect("/employees");
});

app.post("/employees/add",async(req,res)=>{const b=req.body;if(!req.session.employeeCsrf||b.csrf!==req.session.employeeCsrf)return res.sendStatus(403);if(!employeePayFields(b))return res.status(400).send("Invalid hourly rate or leave loading.");if(typeof b.name!=="string"||!b.name.trim()||!employeeNum(b.weekly,38)||!employeeEmailValid(String(b.email||"").trim()))return res.sendStatus(400);await Q("insert into ga_employees(name,position,weekly_hours,email,hourly_rate,leave_loading) values($1,$2,$3,$4,$5,$6)",[b.name.trim().slice(0,200),String(b.position||"").slice(0,200),Number(b.weekly),String(b.email||"").trim(),b.rate===""?null:Number(b.rate),Number(b.loading)]);res.redirect("/employees");});
app.post("/employees/:id/edit",async(req,res)=>{const b=req.body;if(!req.session.employeeCsrf||b.csrf!==req.session.employeeCsrf)return res.sendStatus(403);if(!employeePayFields(b))return res.status(400).send("Invalid hourly rate or leave loading.");if(!/^\d+$/.test(req.params.id)||typeof b.name!=="string"||!b.name.trim()||!employeeNum(b.weekly,38)||!employeeEmailValid(String(b.email||"").trim())||!employeeNum(b.annual,100000)||!employeeNum(b.personal,100000)||(b.start&&!employeeDate(b.start))||(b.baseline&&(!employeeDate(b.baseline)||b.baseline>employeeToday()||(b.start&&b.baseline<b.start))))return res.sendStatus(400);await Q("update ga_employees set name=$1,position=$2,weekly_hours=$3,start_date=$4,balance_date=$5,annual_open=$6,personal_open=$7,email=$9,hourly_rate=$10,leave_loading=$11 where id=$8",[b.name.trim().slice(0,200),String(b.position||"").slice(0,200),Number(b.weekly),b.start||null,b.baseline||null,Number(b.annual),Number(b.personal),req.params.id,String(b.email||"").trim(),b.rate===""?null:Number(b.rate),Number(b.loading)]);res.redirect("/employees");});
app.post("/employees/:id/leave",async(req,res)=>{const b=req.body;if(!req.session.employeeCsrf||b.csrf!==req.session.employeeCsrf)return res.sendStatus(403);if(!/^\d+$/.test(req.params.id)||b.kind!=="personal"||!employeeDate(b.day)||b.day>employeeToday()||!employeeNum(b.hours,24)||Number(b.hours)<=0)return res.sendStatus(400);const c=await pool.connect();try{await c.query("begin");await c.query("select id from ga_employees where id=$1 for update",[req.params.id]);const overlap=await c.query("select 1 from ga_employee_leave where employee_id=$1 and leave_date=$2 and kind='annual'",[req.params.id,b.day]);if(overlap.rowCount){await c.query("rollback");return res.status(409).send("Annual leave already exists for this date. Review the booking before recording sick leave.");}await c.query("insert into ga_employee_leave(employee_id,kind,leave_date,hours) values($1,$2,$3,$4)",[req.params.id,b.kind,b.day,Number(b.hours)]);await c.query("commit");res.redirect("/employees");}catch(err){await c.query("rollback");throw err;}finally{c.release();}});

const PORT=Number(process.env.PORT)||10000;app.listen(PORT,"0.0.0.0",()=>console.log(`Greenair Invoice listening on ${PORT}`));init().then(()=>{console.log("Database initialised");scheduledSnapshot();setInterval(scheduledSnapshot,SNAPSHOT_INTERVAL_MS).unref();maintenanceReminderTick().catch(console.error);setInterval(()=>maintenanceReminderTick().catch(console.error),60*60*1000).unref();dailySchedulePdfTick().catch(console.error);setInterval(()=>dailySchedulePdfTick().catch(console.error),60*1000).unref();}).catch(e=>console.error("Database init error",e));
