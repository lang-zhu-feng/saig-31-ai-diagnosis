'use strict'
const path=require('node:path'),fs=require('node:fs')
const {DatabaseSync}=require('node:sqlite')
const data=process.env.DB||path.join(process.env.DATA_DIR||__dirname,'data.sqlite')
fs.mkdirSync(path.dirname(data),{recursive:true})
const db=new DatabaseSync(data)
db.exec('pragma foreign_keys=on;pragma busy_timeout=5000;')
const one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a)
module.exports={db,one,all,run}
