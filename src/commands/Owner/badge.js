const{
 MessageFlags,ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,SectionBuilder,ThumbnailBuilder,
 ActionRowBuilder,ButtonBuilder,ButtonStyle,UserSelectMenuBuilder,StringSelectMenuBuilder,StringSelectMenuOptionBuilder
}=require("discord.js");

const FOOTER=`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const RANKS=["Owner","Developer","Manager","Admin","Staff","VIP"];
const MAX=10;

module.exports={
 name:"badge",description:"Manage user badges.",category:"Owner",
 usage:"badge <add|remove|show|list>",example:"badge add",owner:true,

 async execute(message,args,client){
  const action=args[0]?.toLowerCase();
  const prefix=client.prefix||".";

  const send=(title,text,extra="")=>message.reply({
   components:[new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}${extra?`\n-# ${extra}`:""}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
   flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}
  });

  const profile=id=>{
   let p=client.db.profiles.get(id);
   if(!p)p={userId:id,badges:[],rank:"User"};
   if(!Array.isArray(p.badges))p.badges=[];
   return p;
  };

  const save=(id,p)=>client.db.profiles.set(id,p);
  const norm=x=>x.toLowerCase().replace(/[^a-z0-9]/g,"");

  const getAllProfiles=()=>{
   const db=client.db.profiles;
   if(typeof db.all==="function")return db.all();
   if(typeof db.find==="function")return db.find();
   return [];
  };

  if(!["add","remove","show","list"].includes(action)){
   return send("Badge Manager",
    `**Add Badges**\n> \`${prefix}badge add\`\n\n`+
    `**Remove Badges**\n> \`${prefix}badge remove\`\n\n`+
    `**View User**\n> \`${prefix}badge show <user>\`\n\n`+
    `**List Badges**\n> \`${prefix}badge list\``);
  }

  if(action==="list"){
   const custom=new Set();
   for(const p of getAllProfiles()||[]){
    for(const b of p.badges||[])if(!RANKS.some(r=>norm(r)===norm(b)))custom.add(b);
   }
   const badges=[...RANKS,...custom];
   return send("Available Badges",
    badges.length?badges.map(b=>`> \`${b}\``).join("\n"):"> No badges registered.",
    `${badges.length} badge${badges.length===1?"":"s"} available`);
  }

  if(action==="show"){
   const id=args[1]?.replace(/[<@!>]/g,"");
   const user=await client.users.fetch(id).catch(()=>null);
   if(!user)return send("Badge Manager","> Please provide a valid user.");
   const p=profile(user.id);
   const rank=p.rank&&p.rank!=="User"?`**Primary Rank**\n> \`${p.rank}\``:"";
   const badges=p.badges.length?`**Badges**\n${p.badges.map(b=>`> \`${b}\``).join("\n")}`:"";
   const sec=new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
     rank||badges?`${rank}${rank&&badges?"\n\n":""}${badges}`:"> No special badges or ranks."
    ))
    .setThumbnailAccessory(new ThumbnailBuilder().setURL(user.displayAvatarURL({extension:"png",size:256})));
   return message.reply({
    components:[new ContainerBuilder()
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### User Badge Profile\n-# ${user.username}`))
     .addSeparatorComponents(new SeparatorBuilder()).addSectionComponents(sec)
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# User ID: ${user.id}`))
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
    flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}
   });
  }

  const mode=action;
  const userSelect=new UserSelectMenuBuilder()
   .setCustomId(`badge_user_${mode}`).setPlaceholder(`Select a user to ${mode}...`).setMinValues(1).setMaxValues(1);

  const container=new ContainerBuilder()
   .addTextDisplayComponents(new TextDisplayBuilder().setContent(
    `### ${mode==="add"?"Add Badges":"Remove Badges"}\n-# Select a user first`
   ))
   .addSeparatorComponents(new SeparatorBuilder())
   .addTextDisplayComponents(new TextDisplayBuilder().setContent(
    mode==="add"?"> Choose the user who should receive the selected badges.":"> Choose the user whose badges should be removed."
   ))
   .addActionRowComponents(new ActionRowBuilder().addComponents(userSelect))
   .addSeparatorComponents(new SeparatorBuilder())
   .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));

  const sent=await message.reply({
   components:[container],flags:MessageFlags.IsComponentsV2,allowedMentions:{repliedUser:false,parse:[]}
  });

  const filter=i=>i.user.id===message.author.id;
  const col=sent.createMessageComponentCollector({time:120000,filter});

  col.on("collect",async i=>{
   if(i.customId!==`badge_user_${mode}`)return;
   const user=await client.users.fetch(i.values[0]).catch(()=>null);
   if(!user)return i.reply({content:"User not found.",ephemeral:true});

   const p=profile(user.id);
   const available=mode==="add"
    ?RANKS.filter(r=>p.rank!==r).concat(["Custom Badge"])
    :[...(p.rank&&p.rank!=="User"?[p.rank]:[]),...p.badges];

   const options=available.slice(0,25).map(b=>new StringSelectMenuOptionBuilder()
    .setLabel(b.slice(0,100)).setValue(b).setDescription(
     RANKS.includes(b)?`Set primary rank: ${b}`:"Manage this badge"
    ));

   if(!options.length){
    return i.update({
     components:[new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${mode==="add"?"Add Badges":"Remove Badges"}\n-# ${user.username}`))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent("> This user has no badges available to remove."))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
     flags:MessageFlags.IsComponentsV2
    });
   }

   const select=new StringSelectMenuBuilder()
    .setCustomId(`badge_pick_${mode}_${user.id}`)
    .setPlaceholder(`Select badges to ${mode}...`)
    .setMinValues(1).setMaxValues(Math.min(options.length,MAX))
    .addOptions(options);

   const sec=new SectionBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
     `**User**\n> ${user}\n\n**Current Badges**\n> ${p.badges.length?p.badges.join(", "):"None"}`
    ))
    .setThumbnailAccessory(new ThumbnailBuilder().setURL(user.displayAvatarURL({extension:"png",size:256})));

   await i.update({
    components:[new ContainerBuilder()
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${mode==="add"?"Add Badges":"Remove Badges"}\n-# ${user.username}`))
     .addSeparatorComponents(new SeparatorBuilder()).addSectionComponents(sec)
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**Select multiple badges below**\n-# Up to ${Math.min(options.length,MAX)} can be selected`
     ))
     .addActionRowComponents(new ActionRowBuilder().addComponents(select))
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
    flags:MessageFlags.IsComponentsV2
   });
  });

  col.on("collect",async i=>{
   if(!i.customId.startsWith(`badge_pick_${mode}_`))return;
   const id=i.customId.split("_").pop(),user=await client.users.fetch(id).catch(()=>null);
   if(!user)return i.reply({content:"User not found.",ephemeral:true});

   const p=profile(id),values=i.values;
   let changed=[];

   if(mode==="add"){
    for(const value of values){
     const rank=RANKS.find(r=>norm(r)===norm(value));
     if(rank){p.rank=rank;changed.push(rank);continue}
     if(value==="Custom Badge")continue;
     if(!p.badges.some(b=>b.toLowerCase()===value.toLowerCase())){p.badges.push(value);changed.push(value)}
    }
   }else{
    for(const value of values){
     const rank=RANKS.find(r=>norm(r)===norm(value));
     if(rank&&p.rank===rank){p.rank="User";changed.push(rank);continue}
     const index=p.badges.findIndex(b=>b.toLowerCase()===value.toLowerCase());
     if(index!==-1)changed.push(p.badges.splice(index,1)[0]);
    }
   }

   save(id,p);
   await i.update({
    components:[new ContainerBuilder()
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Badges ${mode==="add"?"Added":"Removed"}\n-# ${user.username}`))
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      changed.length?`**Updated**\n${changed.map(x=>`> \`${x}\``).join("\n")}`:"> No changes were made."
     ))
     .addSeparatorComponents(new SeparatorBuilder())
     .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER))],
    flags:MessageFlags.IsComponentsV2
   });
   col.stop();
  });

  col.on("end",async()=>{});
 }
};