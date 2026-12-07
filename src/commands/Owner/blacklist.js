const {MessageFlags,ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SectionBuilder,ThumbnailBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle
}=require("discord.js");
const notifier=require("../../utils/accessNotifier");

const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const SIZE=10;

module.exports={
  name:"blacklist",aliases:["bl"],category:"Owner",
  description:"Blacklist users with a reason.",owner:true,
  usage:"blacklist <add|remove|list|clear> <user> [reason]",args:false,

  slashOptions:[
    {name:"add",description:"Add a user to the blacklist",type:1,options:[
      {name:"user",description:"User to blacklist",type:6,required:true},
      {name:"reason",description:"Reason for the blacklist",type:3,required:false}
    ]},
    {name:"remove",description:"Remove a user from the blacklist",type:1,options:[
      {name:"user",description:"User to remove",type:6,required:true}
    ]},
    {name:"clear",description:"Remove everyone from the blacklist",type:1,options:[]},
    {name:"list",description:"View blacklisted users",type:1,options:[]}
  ],

  async slashExecute(interaction,client){
    if(!client.owners.includes(interaction.user.id))return;
    const sub=interaction.options.getSubcommand();
    const user=interaction.options.getUser("user");
    const reason=interaction.options.getString("reason")?.trim()||"No reason provided.";

    if(sub==="list")return list(interaction,client);
    if(sub==="clear")return clear(interaction,client);

    if(!user)return send(interaction,"Blacklist","Please provide a valid user.");

    if(sub==="add"){
      if(client.db.blacklist.get(user.id))
        return send(interaction,"Already Blacklisted",`**User:** ${safeUser(user)}\n**Reason:** Already blacklisted.`);
      client.db.blacklist.set(user.id,{developer:interaction.user.id,reason});
      notifier.notifyBlacklisted(client,user,{moderator:interaction.user,reason});
      return send(interaction,"User Blacklisted",`**User:** ${safeUser(user)}\n**Reason:** ${reason}`);
    }

    if(sub==="remove"){
      if(!client.db.blacklist.get(user.id))
        return send(interaction,"Not Blacklisted",`**User:** ${safeUser(user)}\nThis user is not blacklisted.`);
      client.db.blacklist.delete(user.id);
      notifier.notifyUnblacklisted(client,user,{moderator:interaction.user});
      return send(interaction,"Blacklist Removed",`**User:** ${safeUser(user)}\nThe user has been removed.`);
    }
  },

  async execute(message,args,client){
    if(!client.owners.includes(message.author.id))return;
    const opt=args[0]?.toLowerCase();

    if(!opt)return send(message,"Blacklist Manager",
      `**Add**\n> \`${client.prefix||"."}blacklist add <user> <reason>\`\n\n`+
      `**Remove**\n> \`${client.prefix||"."}blacklist remove <user>\`\n\n`+
      `**List**\n> \`${client.prefix||"."}blacklist list\`\n\n`+
      `**Clear**\n> \`${client.prefix||"."}blacklist clear\``);

    if(["list","l","show"].includes(opt))return list(message,client);
    if(["clear","c"].includes(opt))return clear(message,client);

    if(["add","a","+"].includes(opt)){
      const user=message.mentions.users.first()||await client.users.fetch(args[1]?.replace(/[<@!>]/g,"")).catch(()=>null);
      if(!user)return send(message,"Blacklist","> Please provide a valid user.");
      if(client.db.blacklist.get(user.id))
        return send(message,"Already Blacklisted",`**User:** ${safeUser(user)}\nThis user is already blacklisted.`);

      const reason=args.slice(2).join(" ").trim()||"No reason provided.";
      client.db.blacklist.set(user.id,{developer:message.author.id,reason});
      notifier.notifyBlacklisted(client,user,{moderator:message.author,reason});
      return send(message,"User Blacklisted",`**User:** ${safeUser(user)}\n**Reason:** ${reason}`);
    }

    if(["remove","r","-"].includes(opt)){
      if(args[1]?.toLowerCase()==="all")return clear(message,client);
      const user=message.mentions.users.first()||await client.users.fetch(args[1]?.replace(/[<@!>]/g,"")).catch(()=>null);
      if(!user)return send(message,"Blacklist","> Please provide a valid user.");
      if(!client.db.blacklist.get(user.id))
        return send(message,"Not Blacklisted",`**User:** ${safeUser(user)}\nThis user is not blacklisted.`);
      client.db.blacklist.delete(user.id);
      notifier.notifyUnblacklisted(client,user,{moderator:message.author});
      return send(message,"Blacklist Removed",`**User:** ${safeUser(user)}\nThe user has been removed.`);
    }

    return send(message,"Blacklist Manager","> Unknown action. Use `add`, `remove`, `list` or `clear`.");
  }
};

function safeUser(user){
  return `\`${user.username}\` (\`${user.id}\`)`;
}

function base(title,text){
  return new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
}

function send(target,title,text){
  return target.reply({
    components:[base(title,text)],
    flags:MessageFlags.IsComponentsV2,
    allowedMentions:{repliedUser:false,parse:[]}
  });
}

async function list(target,client){
  const data=client.db.blacklist.getAll()||[];
  if(!data.length)return send(target,"Blacklisted Users","> No users are currently blacklisted.");

  let page=0;
  const pages=Math.ceil(data.length/SIZE);

  const build=async()=>{
    const rows=data.slice(page*SIZE,page*SIZE+SIZE);
    const text=await Promise.all(rows.map(async(d,i)=>{
      const u=await client.users.fetch(d.userId).catch(()=>null);
      const name=u?u.username:"Unknown User";
      const reason=d.reason||"No reason provided.";
      return `**${page*SIZE+i+1}. \`${name}\`**\n> ID: \`${d.userId}\`\n> Reason: ${reason}`;
    }));

    const c=new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Blacklisted Users\n-# ${data.length} user${data.length===1?"":"s"} blacklisted`))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text.join("\n\n")));

    if(pages>1)c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Page ${page+1} / ${pages}`));

    return c.addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
  };

  const buttons=()=>pages<2?null:new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("bl_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page===0),
    new ButtonBuilder().setCustomId("bl_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1),
    new ButtonBuilder().setCustomId("bl_close").setLabel("Close").setStyle(ButtonStyle.Danger)
  );

  const components=async()=>{
    const x=[await build()],b=buttons();
    if(b)x.push(b);
    return x;
  };

  const msg=await target.reply({
    components:await components(),
    flags:MessageFlags.IsComponentsV2,
    allowedMentions:{repliedUser:false,parse:[]}
  });

  if(pages<2)return;

  const col=msg.createMessageComponentCollector({
    time:120000,
    filter:i=>i.user.id===target.author?.id||i.user.id===target.user?.id
  });

  col.on("collect",async i=>{
    if(i.customId==="bl_close"){
      col.stop();
      return i.message.delete().catch(()=>{});
    }
    if(i.customId==="bl_prev")page=Math.max(0,page-1);
    if(i.customId==="bl_next")page=Math.min(pages-1,page+1);
    await i.update({
      components:await components(),
      flags:MessageFlags.IsComponentsV2
    });
  });

  col.on("end",async()=>{
    const b=buttons();
    if(b)b.components.forEach(x=>x.setDisabled(true));
    await msg.edit({
      components:[await build(),...(b?[b]:[])]
    }).catch(()=>{});
  });
}

async function clear(target,client){
  const data=client.db.blacklist.getAll()||[];
  if(!data.length)return send(target,"Blacklist","> No users are currently blacklisted.");

  for(const u of data)client.db.blacklist.delete(u.userId);
  for(const u of data)notifier.notifyUnblacklisted(client,u.userId,{moderator:target.author||target.user});
  return send(target,"Blacklist Cleared",`> Removed **${data.length}** blacklisted user${data.length===1?"":"s"}.`);
}
