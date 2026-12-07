const fs=require("fs"),path=require("path");
const{ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SectionBuilder,ThumbnailBuilder,MessageFlags}=require("discord.js");
const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;

module.exports={
 name:"reload",category:"Owner",aliases:["rd","reloadall","rdall", "rl"],description:"Reload commands and system files.",
 usage:"<command|all|everything>",owner:true,
 slashOptions:[{name:"target",description:"Command name, all, or everything",type:3,required:true}],
 async slashExecute(i,c){if(!c.owners.includes(i.user.id))return;return run(i,i.options.getString("target").toLowerCase(),c)},
 async execute(m,a,c){if(!c.owners.includes(m.author.id))return;if(!a[0])return reply(m,"Reload","Use `reload <command|all|everything>`.");return run(m,a[0].toLowerCase(),c)}
};

async function run(t,target,c){
 const send=async(title,body,stats)=>{
  const icon=c.user?.displayAvatarURL({extension:"png",size:256});
  const sec=new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(body));
  if(icon)sec.setThumbnailAccessory(new ThumbnailBuilder().setURL(icon));
  const box=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`)).addSeparatorComponents(new SeparatorBuilder()).addSectionComponents(sec).addSeparatorComponents(new SeparatorBuilder());
  if(stats)box.addTextDisplayComponents(new TextDisplayBuilder().setContent(stats)).addSeparatorComponents(new SeparatorBuilder());
  box.addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
  const p={components:[box],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}};
  return t.applicationId?(t.deferred||t.replied?t.editReply(p):t.reply(p)):t.reply(p);
 };
 try{
  if(target==="all"||target==="everything"){
   const s={commands:0,slash:0,events:0,core:0};
   const clear=d=>{if(!fs.existsSync(d))return;for(const f of fs.readdirSync(d)){const x=path.join(d,f);if(fs.lstatSync(x).isDirectory())clear(x);else if(f.endsWith(".js")){try{delete require.cache[require.resolve(x)];s.core++}catch{}}}};
   for(const d of["schema","utils","loaders","structures","custom"])clear(path.join(process.cwd(),"src",d));
   const cfg=path.join(process.cwd(),"src/config.js");if(fs.existsSync(cfg)){delete require.cache[require.resolve(cfg)];try{c.config=require(cfg);s.core++}catch{}}
   c.commands.clear();c.slashCommands.clear();c.aliases?.clear();
   const root=path.join(process.cwd(),"src/commands");
   for(const cat of fs.readdirSync(root)){const dir=path.join(root,cat);if(!fs.lstatSync(dir).isDirectory())continue;
    for(const f of fs.readdirSync(dir).filter(x=>x.endsWith(".js"))){try{const p=path.join(dir,f),r=require.resolve(p);delete require.cache[r];const x=require(r);s.commands++;if(x.name){c.commands.set(x.name,x);for(const a of[].concat(x.aliases||[]))c.aliases?.set(a,x.name);if(x.slashExecute||x.slashOptions){c.slashCommands.set(x.name,{name:x.name,description:x.description||"No description provided",options:x.slashOptions||[],...x});s.slash++}}}catch(e){console.error(`Reload ${f}:`,e)}}
   }
   if(target==="everything"){for(const d of["Client","Node","Players"]){const dir=path.join(process.cwd(),"src/events",d);if(!fs.existsSync(dir))continue;for(const f of fs.readdirSync(dir).filter(x=>x.endsWith(".js"))){try{delete require.cache[require.resolve(path.join(dir,f))];s.events++}catch{}}}}
   return send("System Reloaded","> All requested system files have been refreshed.",`**Commands:** \`${s.commands}\`\n**Slash Commands:** \`${s.slash}\`\n**Events:** \`${s.events}\`\n**Core Files:** \`${s.core}\``);
  }
  const old=c.commands.get(target)||c.commands.find(x=>x.aliases?.includes(target));
  if(!old)return send("Command Not Found",`> \`${target}\` was not found.`);
  const dir=path.join(process.cwd(),"src/commands",old.category),f=fs.readdirSync(dir).find(x=>x.toLowerCase()===`${old.name.toLowerCase()}.js`)||`${old.name}.js`,p=path.resolve(dir,f);
  delete require.cache[require.resolve(p)];const x=require(p);
  c.aliases?.forEach((v,k)=>{if(v===old.name)c.aliases.delete(k)});
  c.commands.set(x.name,x);for(const a of[].concat(x.aliases||[]))c.aliases?.set(a,x.name);
  if(x.slashExecute||x.slashOptions)c.slashCommands.set(x.name,{name:x.name,description:x.description||"No description provided",options:x.slashOptions||[],...x});
  return send("Command Reloaded",`> **${x.name}** has been reloaded successfully.`,`**Category:** \`${x.category||"Unknown"}\`\n**Aliases:** \`${[].concat(x.aliases||[]).join(", ")||"None"}\``);
 }catch(e){console.error(e);return send("Reload Failed",`> \`${e.message||e}\``)}
}
function reply(t,title,body){return t.reply({components:[new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`)).addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(body)).addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}})}