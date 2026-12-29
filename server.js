const express = require("express");
const Database = require("better-sqlite3");
const path = require("path");
const app = express();
const db = new Database(process.env.DB_FILE || "medroute.db");
const PORT = process.env.PORT || 3000;

app.use(express.json({limit:"100kb"}));
app.use(express.static(path.join(__dirname, "public")));

db.exec(`
CREATE TABLE IF NOT EXISTS ambulances (
 id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL,
 driver TEXT NOT NULL, type TEXT NOT NULL, area TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Available'
);
CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT, patient TEXT NOT NULL,
 phone TEXT NOT NULL, pickup TEXT NOT NULL, emergency TEXT NOT NULL,
 priority TEXT NOT NULL, ambulance_id INTEGER, hospital TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(ambulance_id) REFERENCES ambulances(id)
);
`);
try { db.exec("ALTER TABLE requests ADD COLUMN response TEXT NOT NULL DEFAULT ''"); } catch (_) {}
const count = db.prepare("SELECT COUNT(*) n FROM ambulances").get().n;
if (!count) {
 const insert = db.prepare("INSERT INTO ambulances(code,driver,type,area,status) VALUES(?,?,?,?,?)");
 [["MR-101","Arun Kumar","ALS","Vellore","Available"],["MR-102","Suresh","BLS","Katpadi","Available"],["MR-103","Rahul","Patient Transport","Vellore","On Trip"],["MR-104","Karthik","ALS","Ranipet","Available"]]
 .forEach(x=>insert.run(...x));
}

const roles = ["Caller","Dispatcher","Driver","Hospital","Admin"];
function role(req,res,next){
 const r=req.get("x-medroute-role") || "Caller";
 if(!roles.includes(r)) return res.status(403).json({error:"Invalid role"});
 req.role=r; next();
}
const allow=(...r)=>(req,res,next)=>r.includes(req.role)?next():res.status(403).json({error:"This action is not available for your selected role."});
const allRequests=()=>db.prepare(`SELECT r.*, a.code ambulance_code, a.driver ambulance_driver
 FROM requests r LEFT JOIN ambulances a ON a.id=r.ambulance_id ORDER BY
 CASE r.priority WHEN 'Critical' THEN 1 WHEN 'Serious' THEN 2 ELSE 3 END, r.created_at DESC`).all();

app.get("/api/health",(req,res)=>res.json({ok:true,service:"MedRoute API"}));
app.get("/api/dashboard",role,(req,res)=>{
 const requests=allRequests(), ambulances=db.prepare("SELECT * FROM ambulances ORDER BY code").all();
 res.json({requests,ambulances,stats:{
  total:requests.length,pending:requests.filter(x=>x.status==="Pending").length,
  active:requests.filter(x=>["Assigned","En Route","Picked Up"].includes(x.status)).length,
  completed:requests.filter(x=>x.status==="Completed").length,
  available:ambulances.filter(x=>x.status==="Available").length
 }});
});
app.post("/api/requests",role,allow("Caller","Admin"),(req,res)=>{
 const {patient,phone,pickup,emergency,priority,hospital}=req.body||{};
 if(![patient,phone,pickup,emergency,priority,hospital].every(v=>typeof v==="string"&&v.trim()))
  return res.status(400).json({error:"Please complete all required fields."});
 if(!/^[6-9]\d{9}$/.test(phone.trim())) return res.status(400).json({error:"Enter a valid 10-digit Indian mobile number."});
 if(!["Critical","Serious","Normal"].includes(priority)) return res.status(400).json({error:"Invalid priority."});
 const info=db.prepare(`INSERT INTO requests(patient,phone,pickup,emergency,priority,hospital) VALUES(?,?,?,?,?,?)`)
 .run(patient.trim().slice(0,80),phone.trim(),pickup.trim().slice(0,180),emergency.trim().slice(0,80),priority,hospital.trim().slice(0,100));
 res.status(201).json(db.prepare("SELECT * FROM requests WHERE id=?").get(info.lastInsertRowid));
});
app.post("/api/requests/:id/assign",role,allow("Dispatcher","Admin"),(req,res)=>{
 const id=Number(req.params.id), ambulanceId=Number(req.body.ambulanceId);
 const request=db.prepare("SELECT * FROM requests WHERE id=?").get(id);
 const ambulance=db.prepare("SELECT * FROM ambulances WHERE id=?").get(ambulanceId);
 if(!request) return res.status(404).json({error:"Request not found."});
 if(request.status!=="Pending") return res.status(409).json({error:"Only pending requests can be assigned."});
 if(!ambulance||ambulance.status!=="Available") return res.status(409).json({error:"Select an available ambulance."});
 const tx=db.transaction(()=>{
  db.prepare("UPDATE requests SET ambulance_id=?,status='Assigned' WHERE id=?").run(ambulanceId,id);
  db.prepare("UPDATE ambulances SET status='Assigned' WHERE id=?").run(ambulanceId);
 });
 tx(); res.json({ok:true});
});
app.patch("/api/requests/:id/status",role,allow("Driver","Admin"),(req,res)=>{
 const id=Number(req.params.id), next=req.body.status;
 const r=db.prepare("SELECT * FROM requests WHERE id=?").get(id);
 const order=["Assigned","En Route","Picked Up","Completed"];
 if(!r) return res.status(404).json({error:"Request not found."});
 if(!order.includes(next)||order.indexOf(next)!==order.indexOf(r.status)+1)
  return res.status(400).json({error:"Trip updates must follow Assigned → En Route → Picked Up → Completed."});
 const tx=db.transaction(()=>{
  db.prepare("UPDATE requests SET status=? WHERE id=?").run(next,id);
  if(next==="Completed"&&r.ambulance_id) db.prepare("UPDATE ambulances SET status='Available' WHERE id=?").run(r.ambulance_id);
  else if(r.ambulance_id) db.prepare("UPDATE ambulances SET status=? WHERE id=?").run(next==="Assigned"?"Assigned":"On Trip",r.ambulance_id);
 });
 tx(); res.json({ok:true});
});
app.patch("/api/requests/:id/response",role,allow("Dispatcher","Admin"),(req,res)=>{
 const id=Number(req.params.id), message=String((req.body||{}).message||"").trim();
 if(!message) return res.status(400).json({error:"Enter a response message."});
 if(message.length>500) return res.status(400).json({error:"Response must be 500 characters or fewer."});
 const result=db.prepare("UPDATE requests SET response=? WHERE id=?").run(message,id);
 if(!result.changes) return res.status(404).json({error:"Request not found."});
 res.json({ok:true});
});
app.patch("/api/ambulances/:id",role,allow("Admin"),(req,res)=>{
 const {status}=req.body||{};
 if(!["Available","Under Maintenance"].includes(status)) return res.status(400).json({error:"Invalid ambulance status."});
 const result=db.prepare("UPDATE ambulances SET status=? WHERE id=?").run(status,Number(req.params.id));
 if(!result.changes) return res.status(404).json({error:"Ambulance not found."});
 res.json({ok:true});
});
app.post("/api/demo/reset",role,allow("Admin"),(req,res)=>{
 const tx=db.transaction(()=>{
  db.prepare("DELETE FROM requests").run();
  db.prepare("UPDATE ambulances SET status=CASE WHEN code='MR-103' THEN 'On Trip' ELSE 'Available' END").run();
 });
 tx(); res.json({ok:true});
});
app.listen(PORT,()=>console.log(`MedRoute running on http://localhost:${PORT}`));