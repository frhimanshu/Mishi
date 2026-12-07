const{ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,UserSelectMenuBuilder,MessageFlags}=require("discord.js");
const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const SIZE=5;

module.exports={
 name:"mutual",aliases:["mutualservers","sharedservers"],category:"Owner",
 description:"Show mutual servers with one or multiple users.",owner:true,args:false,usage:"",
 slashOptions:[],
 async slashExecute(i,c){if(!c.owners.includes(i.user.id))return;return menu(i,c)},
 async execute(m,a,c){if(!c.owners.includes(m.author.id))return;return menu(m,c)}
};

async function menu(target,client){
 const select=new UserSelectMenuBuilder().setCustomId("mutual_users").setPlaceholder("Select users...")
  .setMinValues(1).setMaxValues(10);
 const c=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("### Mutual Servers\n-# Select one or multiple users"))
  .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent("Choose users below to find the servers shared with each selected user."))
  .addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(new ActionRowBuilder().addComponents(select))
  .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
 const msg=await target.reply({components:[c],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}});
 const col=msg.createMessageComponentCollector({time:120000,filter:i=>i.user.id===(target.author?.id||target.user?.id),max:1});
 col.on("collect",async i=>show(i,client,i.values));
}

async function show(i,client,ids){
 const blocks=[];
 for(const id of ids){
  const user=await client.users.fetch(id).catch(()=>null);if(!user)continue;
  const mutual=[];
  for(const[guildId,guild]of client.guilds.cache){
   const member=await guild.members.fetch(id).catch(()=>null);
   if(member)mutual.push(guild);
  }
  blocks.push(`**${user.username}** \`(${user.id})\`\n${mutual.length?mutual.slice(0,SIZE).map((g,n)=>`> ${n+1}. **${g.name}** \`(${g.id})\``).join("\n"):"> No mutual servers."}${mutual.length>SIZE?`\n> +${mutual.length-SIZE} more`:""}`);
 }
 const c=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Mutual Servers\n-# ${ids.length} user${ids.length===1?"":"s"} selected`))
  .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(blocks.join("\n\n")||"> No users found."))
  .addSeparatorComponents(new SeparatorBuilder()).addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
 await i.update({components:[c],flags:MessageFlags.IsComponentsV2});
}
