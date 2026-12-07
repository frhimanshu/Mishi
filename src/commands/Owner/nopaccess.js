const{MessageFlags,ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SectionBuilder,ThumbnailBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require("discord.js");
const{checkBotRank}=require("../../utils/permissionCheck");
const notifier=require("../../utils/accessNotifier");
const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;

module.exports={
 name:"nopaccess",aliases:["nopperms","nop"],category:"Owner",description:"Add/remove global no-prefix access.",
 args:false,usage:"<add/remove> <@user|user id>",owner:false,rank:"Admin",
 slashOptions:[
  {name:"add",description:"Add global no-prefix access",type:1,options:[
   {name:"user",description:"User",type:6,required:true},{name:"duration",description:"24h, 10d, 2w, 1m, 1y or permanent",type:3,required:false}
  ]},
  {name:"remove",description:"Remove global no-prefix access",type:1,options:[{name:"user",description:"User",type:6,required:true}]},
  {name:"clear",description:"Remove all global no-prefix access",type:1,options:[]},
  {name:"list",description:"List global no-prefix users",type:1,options:[]},
  {name:"status",description:"Check no-prefix status",type:1,options:[{name:"user",description:"User",type:6,required:true}]}
 ],

 async slashExecute(i,c){
  const sub=i.options.getSubcommand(),u=i.options.getUser("user");
  if(sub==="list")return list(i,c);
  if(sub==="clear")return clear(i,c);
  if(sub==="status")return status(i,c,u);
  return change(i,c,sub,u,i.options.getString("duration"));
 },

 async execute(m,a,c,p){
  if(!a[0])return send(m,"No Prefix Access",`**Usage**\n> \`${p}nop add <@user|user id> [duration]\`\n> \`${p}nop remove <@user|user id>\`\n> \`${p}nop list\`\n> \`${p}nop status <@user|user id>\`\n> \`${p}nop remove all\``);
  const x=a[0].toLowerCase();
  if(["list","show"].includes(x))return list(m,c);
  if(x==="clear"||(x==="remove"&&a[1]?.toLowerCase()==="all"))return clear(m,c);
  const u=await resolve(m,a[1],c);
  if(!u)return send(m,"No Prefix Access","> Please provide a valid user mention or user ID.");
  if(["status","s","check"].includes(x))return status(m,c,u);
  if(["add","a","+"].includes(x))return change(m,c,"add",u,a[2]);
  if(["remove","r","-"].includes(x))return change(m,c,"remove",u);
  return send(m,"No Prefix Access","> Unknown action.");
 }
};

async function resolve(m,value,c){
 return m.mentions?.users.first()||await c.users.fetch(value?.replace(/[<@!>]/g,"")).catch(()=>null);
}
function duration(value){
 if(!value||["p","perm","permanent"].includes(value.toLowerCase()))return null;
 const x=value.match(/^(\d+)(h|hr|hrs|d|day|w|week|m|y|yr|yrs)$/i);
 if(!x)return false;
 const n=+x[1],u=x[2].toLowerCase();
 const ms={h:36e5,hr:36e5,hrs:36e5,d:864e5,day:864e5,w:6048e5,week:6048e5,m:2592e6,y:31536e6,yr:31536e6,yrs:31536e6}[u];
 return new Date(Date.now()+n*ms);
}
function profile(u,extra=""){
 const s=new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`**${u.username}**\n> ID: \`${u.id}\`${extra}`))
  .setThumbnailAccessory(new ThumbnailBuilder().setURL(u.displayAvatarURL({extension:"png",size:256})));
 return s;
}
function base(title,body,section=null){
 let c=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`)).addSeparatorComponents(new SeparatorBuilder());
 if(section)c.addSectionComponents(section).addSeparatorComponents(new SeparatorBuilder());
 if(body)c.addTextDisplayComponents(new TextDisplayBuilder().setContent(body)).addSeparatorComponents(new SeparatorBuilder());
 return c.addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
}
function send(t,title,body,section=null){return t.reply({components:[base(title,body,section)],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}})}
async function change(t,c,action,u,d){
 if(action==="add"){
  let exp=duration(d);
  if(exp===false)return send(t,"Invalid Duration","> Use `24h`, `10d`, `2w`, `1m`, `1y` or `permanent`.",profile(u));
  const old=c.db.noprefix.findOne({userId:u.id,guildId:"GLOBAL",noprefix:true});
  if(old){
   let next=exp===null||old.expiresAt===null?null:new Date(Date.now()+Math.max(0,new Date(old.expiresAt)-Date.now())+(exp-Date.now()));
   c.db.noprefix.updateOne({userId:u.id,guildId:"GLOBAL",noprefix:true},{expiresAt:next});
   notifier.notifyNoPrefixUpdated(c,u,{moderator:t.author||t.user,expiresAt:next});
   return send(t,"No Prefix Updated",next?`**Expiry**\n> <t:${Math.floor(next/1000)}:R>`:"**Access**\n> Permanent",profile(u));
  }
  c.db.noprefix.create({userId:u.id,guildId:"GLOBAL",noprefix:true,expiresAt:exp});
  notifier.notifyNoPrefixGranted(c,u,{moderator:t.author||t.user,expiresAt:exp});
  return send(t,"No Prefix Granted",exp?`**Expiry**\n> <t:${Math.floor(exp/1000)}:R>`:"**Access**\n> Permanent",profile(u));
 }
 const old=c.db.noprefix.findOne({userId:u.id,guildId:"GLOBAL",noprefix:true});
 if(!old)return send(t,"No Prefix Not Found","> This user does not have No Prefix Access.",profile(u));
 c.db.noprefix.deleteOne({userId:u.id,guildId:"GLOBAL",noprefix:true});
 notifier.notifyNoPrefixRemoved(c,u,{moderator:t.author||t.user});
 return send(t,"No Prefix Removed","> Global No Prefix Access has been removed.",profile(u));
}
async function status(t,c,u){
 const x=c.db.noprefix.findOne({userId:u.id,guildId:"GLOBAL",noprefix:true});
 if(!x)return send(t,"No Prefix Status","> **Inactive**\n> This user has no No Prefix Access.",profile(u));
 if(x.expiresAt&&new Date(x.expiresAt)<=new Date())return send(t,"No Prefix Status","> **Expired**",profile(u));
 return send(t,"No Prefix Status",x.expiresAt?`> **Active**\n> Expires <t:${Math.floor(new Date(x.expiresAt)/1000)}:R>`:"> **Active**\n> Permanent",profile(u));
}
async function list(t,c){
 const data=c.db.noprefix.find({guildId:"GLOBAL",noprefix:true})||[];
 if(!data.length)return send(t,"No Prefix Users","> No users currently have No Prefix Access.");
 let page=0;const size=5,pages=Math.ceil(data.length/size);
 const build=async()=>{
  const rows=await Promise.all(data.slice(page*size,page*size+size).map(async(x,i)=>{
   const u=await c.users.fetch(x.userId).catch(()=>null);
   const name=u?.username||"Unknown User",avatar=u?.displayAvatarURL({extension:"png",size:128});
   const exp=x.expiresAt?`<t:${Math.floor(new Date(x.expiresAt)/1000)}:R>`:"Permanent";
   return{u,name,avatar,text:`**${page*size+i+1}. ${name}**\n> ID: \`${x.userId}\`\n> Expires: ${exp}`};
  }));
  const out=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### No Prefix Users\n-# ${data.length} user${data.length===1?"":"s"} • Page ${page+1}/${pages}`)).addSeparatorComponents(new SeparatorBuilder());
  for(const r of rows){out.addSectionComponents(new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(r.text)).setThumbnailAccessory(new ThumbnailBuilder().setURL(r.avatar||"https://cdn.discordapp.com/embed/avatars/0.png")));out.addSeparatorComponents(new SeparatorBuilder())}
  return out.addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
 };
 const buttons=()=>new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("np_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page===0),
  new ButtonBuilder().setCustomId("np_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1),
  new ButtonBuilder().setCustomId("np_close").setLabel("Close").setStyle(ButtonStyle.Danger));
 const msg=await t.reply({components:[await build(),buttons()],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}});
 const col=msg.createMessageComponentCollector({time:120000,filter:i=>i.user.id===(t.author?.id||t.user?.id)});
 col.on("collect",async i=>{if(i.customId==="np_close"){col.stop();return i.message.delete().catch(()=>{})}if(i.customId==="np_prev")page=Math.max(0,page-1);if(i.customId==="np_next")page=Math.min(pages-1,page+1);await i.update({components:[await build(),buttons()],flags:MessageFlags.IsComponentsV2})});
}
async function clear(t,c){
 const ids=(c.db.noprefix.find({guildId:"GLOBAL",noprefix:true})||[]).map(x=>x.userId);
 const r=c.db.noprefix.deleteMany({guildId:"GLOBAL",noprefix:true}),n=r.deletedCount||0;
 ids.forEach(id=>notifier.notifyNoPrefixRemoved(c,id,{moderator:t.author||t.user}));
 return send(t,"No Prefix Cleared",`> Removed **${n}** user${n===1?"":"s"} from global access.`);
}