const {
  ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SectionBuilder,ThumbnailBuilder,
  ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,MessageFlags,
  PermissionFlagsBits
}=require("discord.js");
const emoji=require("../../emojis");

const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PAGE_SIZE=25;

module.exports={
  name:"getinv",aliases:["ginv"],description:"Select a server and get its invite.",category:"Owner",
  owner:true,args:false,usage:"",
  slashOptions:[],

  async slashExecute(interaction,client){
    if(!client.owners.includes(interaction.user.id))return;
    return menu(interaction,client);
  },

  async execute(message,args,client){
    if(!client.owners.includes(message.author.id))return;
    return menu(message,client);
  },

  async getInvite(client,id){
    const guild=client.guilds.cache.get(id);
    if(!guild)return{success:false,error:"Bot is not in this server."};
    try{
      const invites=await guild.invites.fetch().catch(()=>null);
      if(invites?.size){
        const inv=invites.find(i=>!i.expiresAt)||invites.first();
        if(inv)return{success:true,guild,invite:inv.url};
      }
      const channel=guild.channels.cache.find(c=>
        c.isTextBased()&&guild.members.me?.permissionsIn(c).has(PermissionFlagsBits.CreateInstantInvite)
      );
      if(!channel)return{success:false,error:"I cannot create an invite in any channel."};
      const inv=await channel.createInvite({maxAge:0,maxUses:0,unique:false}).catch(()=>null);
      if(!inv)return{success:false,error:"Failed to create an invite. Check my permissions."};
      return{success:true,guild,invite:inv.url};
    }catch(e){
      return{success:false,error:e.message||"Unknown error."};
    }
  }
};

async function menu(target,client){
  const guilds=[...client.guilds.cache.values()].sort((a,b)=>a.name.localeCompare(b.name));
  if(!guilds.length)return send(target,"Get Invite","> The bot is not in any servers.");

  let page=0;
  const pages=Math.max(1,Math.ceil(guilds.length/PAGE_SIZE));

  const build=()=>{
    const list=guilds.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
    const select=new StringSelectMenuBuilder()
      .setCustomId("getinv_server")
      .setPlaceholder("Select a server...")
      .addOptions(list.map(g=>({
        label:g.name.slice(0,100),
        value:g.id,
        description:`${g.memberCount||"?"} members • ${g.id}`.slice(0,100),
      })));

    const c=new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(
        `### Server Invite Manager\n-# ${guilds.length} server${guilds.length===1?"":"s"} available`
      ))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(
        `Select a server below to view its information and generate an invite.`
      ))
      .addSeparatorComponents(new SeparatorBuilder())
      .addActionRowComponents(new ActionRowBuilder().addComponents(select));

    if(pages>1)c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Page ${page+1} / ${pages}`));

    return c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
  };

  const nav=()=>pages<2?null:new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("gi_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page===0),
    new ButtonBuilder().setCustomId("gi_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1),
    new ButtonBuilder().setCustomId("gi_close").setLabel("Close").setStyle(ButtonStyle.Danger)
  );

  const components=()=>{
    const x=[build()],b=nav();
    if(b)x.push(b);
    return x;
  };

  const msg=await target.reply({
    components:components(),flags:MessageFlags.IsComponentsV2,
    allowedMentions:{repliedUser:false,parse:[]}
  });

  const col=msg.createMessageComponentCollector({
    time:120000,
    filter:i=>i.user.id===(target.author?.id||target.user?.id)
  });

  col.on("collect",async i=>{
    if(i.customId==="gi_close"){
      col.stop();
      return i.message.delete().catch(()=>{});
    }

    if(i.customId==="gi_prev")page=Math.max(0,page-1);
    if(i.customId==="gi_next")page=Math.min(pages-1,page+1);

    if(i.customId==="getinv_server"){
      return showServer(i,client,i.values[0]);
    }

    await i.update({
      components:components(),flags:MessageFlags.IsComponentsV2
    });
  });

  col.on("end",async(_,reason)=>{
    if(reason==="messageDelete")return;
    const b=nav();
    if(b)b.components.forEach(x=>x.setDisabled(true));
    await msg.edit({components:[build(),...(b?[b]:[])]}).catch(()=>{});
  });
}

async function showServer(interaction,client,id){
  const result=await module.exports.getInvite(client,id);

  if(!result.success)
    return send(interaction,"Get Invite",`${emoji.cross||"✕"} **Error**\n> ${result.error}`);

  const guild=result.guild;
  const icon=guild.iconURL({extension:"png",size:512});
  let owner=null;
  if(guild.ownerId)owner=await client.users.fetch(guild.ownerId).catch(()=>null);

  const ownerText=owner
    ? `**${owner.username}**\n> ID: \`${owner.id}\``
    : `Unknown Owner\n> ID: \`${guild.ownerId||"Unknown"}\``;

  const info=`**Server Information**
> Name: **${guild.name}**
> ID: \`${guild.id}\`
> Members: **${guild.memberCount||"Unknown"}**
> Created: <t:${Math.floor(guild.createdTimestamp/1000)}:R>

**Server Owner**
> ${ownerText}`;

  const section=new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(info));

  if(icon)section.setThumbnailAccessory(new ThumbnailBuilder().setURL(icon));

  const ownerAvatar=owner?.displayAvatarURL({extension:"png",size:256});
  const ownerSection=new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**Owner Profile**\n> ${owner?.username||"Unknown"}\n> \`${guild.ownerId||"Unknown"}\``
    ));
  if(ownerAvatar)ownerSection.setThumbnailAccessory(new ThumbnailBuilder().setURL(ownerAvatar));

  const buttons=new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel("Open Invite").setStyle(ButtonStyle.Link).setURL(result.invite),
    new ButtonBuilder().setCustomId("gi_back").setLabel("Back").setStyle(ButtonStyle.Secondary)
  );

  const c=new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `### Server Details\n-# Invite generated successfully`
    ))
    .addSeparatorComponents(new SeparatorBuilder())
    .addSectionComponents(section)
    .addSeparatorComponents(new SeparatorBuilder())
    .addSectionComponents(ownerSection)
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**Invite**\n> ${result.invite}`
    ))
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(buttons)
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));

  await interaction.update({
    components:[c],flags:MessageFlags.IsComponentsV2
  }).catch(()=>null);

  const col=interaction.message.createMessageComponentCollector({
    time:120000,
    filter:i=>i.user.id===interaction.user.id
  });

  col.on("collect",async i=>{
    if(i.customId==="gi_back"){
      col.stop();
      return renderMenuUpdate(i,client);
    }
  });
} 

async function renderMenuUpdate(interaction,client){
  const guilds=[...client.guilds.cache.values()].sort((a,b)=>a.name.localeCompare(b.name));
  let page=0;
  const pages=Math.max(1,Math.ceil(guilds.length/PAGE_SIZE));

  const build=()=>{
    const list=guilds.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
    const select=new StringSelectMenuBuilder().setCustomId("getinv_back_server")
      .setPlaceholder("Select a server...")
      .addOptions(list.map(g=>({
        label:g.name.slice(0,100),value:g.id,
        description:`${g.memberCount||"?"} members • ${g.id}`.slice(0,100)
      })));

    const c=new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Server Invite Manager\n-# ${guilds.length} server${guilds.length===1?"":"s"} available`))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent("Select a server below to view its information and generate an invite."))
      .addSeparatorComponents(new SeparatorBuilder())
      .addActionRowComponents(new ActionRowBuilder().addComponents(select));

    if(pages>1)c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Page ${page+1} / ${pages}`));

    return c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
  };

  const nav=()=>pages<2?null:new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("gi_back_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page===0),
    new ButtonBuilder().setCustomId("gi_back_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1),
    new ButtonBuilder().setCustomId("gi_back_close").setLabel("Close").setStyle(ButtonStyle.Danger)
  );

  const components=()=>{
    const x=[build()],b=nav();
    if(b)x.push(b);
    return x;
  };

  await interaction.update({components:components(),flags:MessageFlags.IsComponentsV2});

  const col=interaction.message.createMessageComponentCollector({
    time:120000,filter:i=>i.user.id===interaction.user.id
  });

  col.on("collect",async i=>{
    if(i.customId==="gi_back_close"){
      col.stop();
      return i.message.delete().catch(()=>{});
    }
    if(i.customId==="gi_back_prev")page=Math.max(0,page-1);
    if(i.customId==="gi_back_next")page=Math.min(pages-1,page+1);
    if(i.customId==="getinv_back_server"){
      col.stop();
      return showServer(i,client,i.values[0]);
    }
    await i.update({components:components(),flags:MessageFlags.IsComponentsV2});
  });
}

function send(target,title,text){
  return target.reply({
    components:[new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
    flags:MessageFlags.IsComponentsV2,
    allowedMentions:{repliedUser:false,parse:[]}
  });
}
