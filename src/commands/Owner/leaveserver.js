const{ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,MessageFlags}=require("discord.js");
const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const SIZE=25;

module.exports={
 name:"leaveserver",aliases:["lv"],category:"Owner",description:"Leave multiple servers.",owner:true,args:false,usage:"",
 slashOptions:[],
 async slashExecute(i,c){if(!c.owners.includes(i.user.id))return;return menu(i,c)},
 async execute(m,a,c){if(!c.owners.includes(m.author.id))return;return menu(m,c)}
};

async function menu(target,client){
 const get=()=>[...client.guilds.cache.values()].sort((a,b)=>a.name.localeCompare(b.name));
 let guilds=get(),page=0,pages=Math.max(1,Math.ceil(guilds.length/SIZE));

 const build=()=>{
  guilds=get();pages=Math.max(1,Math.ceil(guilds.length/SIZE));page=Math.min(page,pages-1);
  const list=guilds.slice(page*SIZE,(page+1)*SIZE);
  const select=new StringSelectMenuBuilder().setCustomId("lv_select").setPlaceholder("Select servers to leave...")
   .setMinValues(1).setMaxValues(Math.min(25,list.length)).addOptions(list.map(g=>({
    label:g.name.slice(0,100),value:g.id,
    description:`${g.memberCount||"?"} members • ${g.id}`.slice(0,100)
   })));
  const c=new ContainerBuilder()
   .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Leave Servers\n-# ${guilds.length} servers available`))
   .addSeparatorComponents(new SeparatorBuilder())
   .addTextDisplayComponents(new TextDisplayBuilder().setContent("Select one or multiple servers below. Selected servers will be removed after confirmation."))
   .addSeparatorComponents(new SeparatorBuilder())
   .addActionRowComponents(new ActionRowBuilder().addComponents(select));
  if(pages>1)c.addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Page ${page+1} / ${pages}`));
  return c.addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
 };
 const nav=()=>pages<2?null:new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("lv_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page===0),
  new ButtonBuilder().setCustomId("lv_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1),
  new ButtonBuilder().setCustomId("lv_close").setLabel("Close").setStyle(ButtonStyle.Danger)
 );
 const comps=()=>{const x=[build()],b=nav();if(b)x.push(b);return x};
 const msg=await target.reply({components:comps(),flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}});
 const col=msg.createMessageComponentCollector({time:120000,filter:i=>i.user.id===(target.author?.id||target.user?.id)});
 col.on("collect",async i=>{
  if(i.customId==="lv_close"){col.stop();return i.message.delete().catch(()=>{})}
  if(i.customId==="lv_prev"){page=Math.max(0,page-1);return i.update({components:comps(),flags:MessageFlags.IsComponentsV2})}
  if(i.customId==="lv_next"){page=Math.min(pages-1,page+1);return i.update({components:comps(),flags:MessageFlags.IsComponentsV2})}
  if(i.customId==="lv_select")return confirm(i,client,i.values,col);
 });
 col.on("end",async()=>{});
}

async function confirm(i,client,ids,col){
 const guilds=ids.map(id=>client.guilds.cache.get(id)).filter(Boolean);
 const names=guilds.map(g=>`> **${g.name}**\n> \`${g.id}\``).join("\n\n");
 const row=new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("lv_confirm").setLabel(`Leave ${guilds.length} Server${guilds.length===1?"":"s"}`).setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId("lv_cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary)
 );
 await i.update({components:[
  new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Confirm Leave\n-# ${guilds.length} server${guilds.length===1?"":"s"} selected`))
   .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(names))
   .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent("This action cannot be undone from the bot."))
   .addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(row)
   .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))
 ],flags:MessageFlags.IsComponentsV2});
 const c=i.message.createMessageComponentCollector({time:60000,filter:x=>x.user.id===i.user.id,max:1});
 c.on("collect",async x=>{
  if(x.customId==="lv_cancel"){
   return x.update({components:[new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("### Cancelled\n> No servers were left.")).addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],flags:MessageFlags.IsComponentsV2});
  }
  const left=[],failed=[];
  for(const g of guilds){try{await g.leave();left.push(g.name)}catch(e){failed.push(`${g.name}: ${e.message}`)}}
  const text=`**Left:** ${left.length?left.map(x=>`> ${x}`).join("\n"):"> None"}${failed.length?`\n\n**Failed:**\n${failed.map(x=>`> ${x}`).join("\n")}`:""}`;
  await x.update({components:[new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Leave Servers\n-# Operation completed`)).addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(text)).addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],flags:MessageFlags.IsComponentsV2});
 });
}
