//loqmanas dev
// ------------------------------------------------------------
// UltimateProBot - بوت Discord شامل
// تم إنشاؤه باستخدام discord.js v14 و ES Modules
// ------------------------------------------------------------

import { Client, IntentsBitField, Partials, PermissionFlagsBits, ChannelType, EmbedBuilder } from 'discord.js';
import fetch from 'node-fetch'; // npm i node-fetch@2

// ---------- إعدادات البوت ----------
const config = {
  token: 'YOUR_BOT_TOKEN_HERE',               // توكن البوت
  clientId: 'YOUR_CLIENT_ID_HERE',            // ID للـ Application
  guildId: 'YOUR_GUILD_ID_HERE',              // ID لسيرفر التطوير (اختياري)
  prefix: '/',                               // بادئة النصية (للاستخدام الاختياري)
  logChannelId: 'LOG_CHANNEL_ID',            // قناة تسجيل الأحداث
  aiKey: 'OPENAI_API_KEY',                    // مفتاح OpenAI
  aiModel: 'gpt-3.5-turbo',
  // إعدادات الحماية
  protection: {
    enabled: true,
    antiSpam: true,
    antiRaid: true,
    roleProtection: true,
    channelProtection: true,
  },
};

// ---------- تهيئة العميل ----------
const client = new Client({
  intents: [
    IntentsBitField.Flags.Guilds,
    IntentsBitField.Flags.GuildMessages,
    IntentsBitField.Flags.GuildMembers,
    IntentsBitField.Flags.MessageContent,
    IntentsBitField.Flags.GuildPresences,
  ],
  partials: [Partials.Channel],
});

// ---------- تخزين مؤقت ----------
const tickets = new Map();          // channelId => { ownerId, participants: Set }
const applications = new Map();     // userId => { status: 'pending'|'approved'|'rejected', data }

// ---------- دالة تسجيل الأحداث ----------
async function logAction(description) {
  try {
    const logChannel = await client.channels.fetch(config.logChannelId);
    if (logChannel && logChannel.isTextBased()) {
      await logChannel.send(`🛡️ **سجل:** ${description}`);
    }
  } catch (e) {
    console.error('فشل في إرسال سجل:', e);
  }
}

// ---------- دالة استدعاء AI ----------
async function callAI(prompt) {
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.aiKey}`,
      },
      body: JSON.stringify({
        model: config.aiModel,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.7,
      }),
    });
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || 'لم يتم الحصول على رد من النموذج.';
  } catch (err) {
    console.error('خطأ في استدعاء AI:', err);
    return 'حدث خطأ أثناء التواصل مع خدمة الذكاء الاصطناعي.';
  }
}

// ---------- تسجيل الأوامر (Slash Commands) ----------
client.once('ready', async () => {
  console.log(`✅ ${client.user.tag} جاهز!`);
  await registerCommands();
  await logAction('🔌 تم تشغيل البوت وتسجيل الأوامر.');
});

async function registerCommands() {
  const { REST } = await import('@discordjs/rest');
  const { Routes } = await import('discord-api-types/v10');
  const rest = new REST({ version: '10' }).setToken(config.token);

  const commands = [
    {
      name: 'ticket-open',
      description: 'فتح تذكرة جديدة.',
    },
    {
      name: 'ticket-close',
      description: 'إغلاق التذكرة الحالية.',
    },
    {
      name: 'ticket-add',
      description: 'إضافة عضو إلى التذكرة.',
      options: [{ name: 'user', type: 6, description: 'المستخدم المراد إضافته', required: true }],
    },
    {
      name: 'apply-admin',
      description: 'تقديم طلب للحصول على رتب إدارية.',
      options: [{ name: 'reason', type: 3, description: 'سبب الطلب', required: true }],
    },
    {
      name: 'admin-approve',
      description: 'الموافقة على طلب إداري.',
      options: [{ name: 'user', type: 6, description: 'المستخدم المتقدم', required: true }],
    },
    {
      name: 'admin-reject',
      description: 'رفض طلب إداري.',
      options: [{ name: 'user', type: 6, description: 'المستخدم المتقدم', required: true },
                { name: 'reason', type: 3, description: 'سبب الرفض', required: false }],
    },
    {
      name: 'dashboard',
      description: 'عرض إحصائيات سريعة عن السيرفر.',
    },
    {
      name: 'protect-toggle',
      description: 'تمكين/تعطيل نظام الحماية.',
      options: [{ name: 'status', type: 5, description: 'تفعيل (true) أو تعطيل (false)', required: true }],
    },
    {
      name: 'ai-chat',
      description: 'التحدث مع الذكاء الاصطناعي.',
      options: [{ name: 'question', type: 3, description: 'السؤال أو الاستفسار', required: true }],
    },
    {
      name: 'ai-code',
      description: 'إنشاء كود برمجي من وصف.',
      options: [{ name: 'description', type: 3, description: 'وصف الكود المطلوب', required: true }],
    },
  ];

  try {
    await rest.put(
      Routes.applicationGuildCommands(config.clientId, config.guildId),
      { body: commands },
    );
    console.log('✅ تم تسجيل الأوامر بنجاح.');
  } catch (error) {
    console.error('خطأ في تسجيل الأوامر:', error);
  }
}

// ---------- معالجة الأوامر ----------
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    switch (interaction.commandName) {
      case 'ticket-open':
        await handleTicketOpen(interaction);
        break;
      case 'ticket-close':
        await handleTicketClose(interaction);
        break;
      case 'ticket-add':
        await handleTicketAdd(interaction);
        break;
      case 'apply-admin':
        await handleApplyAdmin(interaction);
        break;
      case 'admin-approve':
        await handleAdminApprove(interaction);
        break;
      case 'admin-reject':
        await handleAdminReject(interaction);
        break;
      case 'dashboard':
        await handleDashboard(interaction);
        break;
      case 'protect-toggle':
        await handleProtectToggle(interaction);
        break;
      case 'ai-chat':
        await handleAIChat(interaction);
        break;
      case 'ai-code':
        await handleAICode(interaction);
        break;
      default:
        await interaction.reply({ content: '⚠️ أمر غير معروف.', ephemeral: true });
    }
  } catch (err) {
    console.error('خطأ في تنفيذ الأمر:', err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true });
    } else {
      await interaction.reply({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true });
    }
    await logAction(`❗ خطأ في الأمر ${interaction.commandName}: ${err.message}`);
  }
});

// ---------- وظائف النظام ----------
async function handleTicketOpen(interaction) {
  // إنشاء قناة خاصة للتذكرة
  const existing = [...tickets.values()].find(t => t.ownerId === interaction.user.id);
  if (existing) {
    return interaction.reply({ content: '⚠️ لديك تذكرة مفتوحة بالفعل.', ephemeral: true });
  }

  const channel = await interaction.guild.channels.create({
    name: `ticket-${interaction.user.username}`,
    type: ChannelType.GuildText,
    permissionOverwrites: [
      {
        id: interaction.guild.roles.everyone.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: interaction.user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
      // إضفاء صلاحيات على دور المشرفين (تعديل حسب الإعدادات)
      {
        id: interaction.guild.roles.everyone.id, // placeholder, استبدال بـ role ID المشرف
        allow: [],
      },
    ],
  });

  tickets.set(channel.id, { ownerId: interaction.user.id, participants: new Set([interaction.user.id]) });

  const embed = new EmbedBuilder()
    .setTitle('🟢 تم فتح تذكرة')
    .setDescription(`مرحبًا ${interaction.user},

تم إنشاء هذه القناة لتستقبل استفسارك. يرجى كتابة ما تحتاجه.، وعند الانتهاء يمكنك استعمال الأمر **/ticket-close** لإغلاق التذكرة.`)
    .setColor('Green');

  await channel.send({ content: `<@${interaction.user.id}>`, embeds: [embed] });
  await interaction.reply({ content: `✅ تم إنشاء تذكرتك: ${channel}`, ephemeral: true });
  await logAction(`🟢 تم فتح تذكرة جديدة بواسطة ${interaction.user.tag} في #${channel.name}`);
}

async function handleTicketClose(interaction) {
  const ticket = tickets.get(interaction.channelId);
  if (!ticket) return interaction.reply({ content: '⚠️ هذا الأمر لا يمكن تنفيذه خارج قناة تذكرة.', ephemeral: true });
  if (ticket.ownerId !== interaction.user.id && !interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
    return interaction.reply({ content: '⚠️ ليس لديك صلاحية إغلاق هذه التذكرة.', ephemeral: true });
  }

  await interaction.reply({ content: '❓ هل أنت متأكد من إغلاق التذكرة؟ اضغط ✅ للتأكيد.', fetchReply: true }).then(async msg => {
    await msg.react('✅');
    const filter = (reaction, user) => reaction.emoji.name === '✅' && user.id === interaction.user.id;
    const collector = msg.createReactionCollector({ filter, max: 1, time: 15000 });
    collector.on('collect', async () => {
      await interaction.channel.delete();
      tickets.delete(interaction.channelId);
      await logAction(`🗑️ تم إغلاق تذكرة #${interaction.channel.name} من قبل ${interaction.user.tag}`);
    });
    collector.on('end', collected => {
      if (collected.size === 0) {
        interaction.followUp({ content: '⏰ انتهى الوقت دون تأكيد.', ephemeral: true });
      }
    });
  });
}

async function handleTicketAdd(interaction) {
  const ticket = tickets.get(interaction.channelId);
  if (!ticket) return interaction.reply({ content: '⚠️ هذا الأمر غير متاح خارج قناة تذكرة.', ephemeral: true });
  if (ticket.ownerId !== interaction.user.id && !interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
    return interaction.reply({ content: '⚠️ ليس لديك صلاحية إضافة أعضاء.', ephemeral: true });
  }
  const user = interaction.options.getUser('user');
  const channel = interaction.channel;
  await channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
  });
  ticket.participants.add(user.id);
  await interaction.reply({ content: `✅ تم إضافة ${user} إلى التذكرة.`, ephemeral: false });
  await logAction(`👥 أضيف ${user.tag} إلى تذكرة #${channel.name} بواسطة ${interaction.user.tag}`);
}

async function handleApplyAdmin(interaction) {
  const userId = interaction.user.id;
  if (applications.has(userId)) {
    return interaction.reply({ content: '⚠️ لديك طلب قيد المعالجة.', ephemeral: true });
  }
  const reason = interaction.options.getString('reason');
  applications.set(userId, { status: 'pending', data: { reason, timestamp: Date.now() } });
  await interaction.reply({ content: '✅ تم استلام طلبك وسيتم مراجعته من قبل المسؤولين.', ephemeral: true });
  await logAction(`📝 ${interaction.user.tag} قدم طلب إداري: "${reason}"`);
}

async function handleAdminApprove(interaction) {
  if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '⚠️ لا تملك صلاحية الموافقة على الطلبات.', ephemeral: true });
  }
  const target = interaction.options.getUser('user');
  const app = applications.get(target.id);
  if (!app || app.status !== 'pending') {
    return interaction.reply({ content: '⚠️ لا يوجد طلب معلق لهذا المستخدم.', ephemeral: true });
  }
  // إعطاء رتبة إدارية (استبدل ID بالرتبة المناسبة)
  const role = interaction.guild.roles.cache.find(r => r.name === 'Admin');
  if (!role) return interaction.reply({ content: '⚠️ لم يتم العثور على رتبة "Admin".', ephemeral: true });
  const member = await interaction.guild.members.fetch(target.id);
  await member.roles.add(role);
  app.status = 'approved';
  await interaction.reply({ content: `✅ تم الموافقة على طلب ${target} ومنحه رتبة ${role.name}.`, ephemeral: false });
  await logAction(`✅ تمت موافقة على طلب إداري لـ ${target.tag} من قبل ${interaction.user.tag}`);
}

async function handleAdminReject(interaction) {
  if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '⚠️ لا تملك صلاحية رفض الطلبات.', ephemeral: true });
  }
  const target = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason') || 'لم يتم تقديم سبب.';
  const app = applications.get(target.id);
  if (!app || app.status !== 'pending') {
    return interaction.reply({ content: '⚠️ لا يوجد طلب معلق لهذا المستخدم.', ephemeral: true });
  }
  app.status = 'rejected';
  await interaction.reply({ content: `❌ تم رفض طلب ${target}. السبب: ${reason}`, ephemeral: false });
  await logAction(`❌ تم رفض طلب إداري لـ ${target.tag} بواسطة ${interaction.user.tag}. السبب: ${reason}`);
}

async function handleDashboard(interaction) {
  const guild = interaction.guild;
  const memberCount = guild.memberCount;
  const openTickets = tickets.size;
  const pendingApps = [...applications.values()].filter(a => a.status === 'pending').length;

  const embed = new EmbedBuilder()
    .setTitle('📊 لوحة تحكم الخادم')
    .addFields(
      { name: 'عدد الأعضاء', value: `${memberCount}`, inline: true },
      { name: 'التذاكر المفتوحة', value: `${openTickets}`, inline: true },
      { name: 'طلبات إدارية قيد الانتظار', value: `${pendingApps}`, inline: true },
      { name: 'حماية عامة', value: config.protection.enabled ? 'مفعلة' : 'معطلة', inline: true },
    )
    .setTimestamp()
    .setColor('Blue');

  await interaction.reply({ embeds: [embed] });
}

async function handleProtectToggle(interaction) {
  if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '⚠️ تحتاج صلاحية الإدارة لتغيير إعدادات الحماية.', ephemeral: true });
  }
  const status = interaction.options.getBoolean('status');
  config.protection.enabled = status;
  await interaction.reply({ content: `✅ تم ${status ? 'تفعيل' : 'إلغاء'} نظام الحماية.`, ephemeral: true });
  await logAction(`⚙️ قام ${interaction.user.tag} بـ ${status ? 'تفعيل' : 'إلغاء'} الحماية العامة.`);
}

async function handleAIChat(interaction) {
  const question = interaction.options.getString('question');
  await interaction.deferReply();
  const answer = await callAI(question);
  await interaction.editReply({ content: answer });
  await logAction(`🤖 تم طلب محادثة AI من ${interaction.user.tag}`);
}

async function handleAICode(interaction) {
  const description = interaction.options.getString('description');
  await interaction.deferReply();
  const prompt = `اكتب لي كودًا بلغة برمجة مناسبة بناءً على الوصف التالي:
"${description}"
قم بشرح مختصر للخطوات إذا كان ذلك ضروريًا.`;
  const code = await callAI(prompt);
  await interaction.editReply({ content: `\`\`\`
${code}
\`\`\`` });
  await logAction(`💻 طلب كود AI من ${interaction.user.tag}`);
}

// ---------- أحداث الحماية (مثال مبسط) ----------
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!config.protection.enabled) return;

  // مثال بسيط لمكافحة السبام (معدل الرسائل خلال 5 ثوانٍ)
  if (config.protection.antiSpam) {
    if (!message.guild) return;
    const now = Date.now();
    if (!client.spamMap) client.spamMap = new Map();
    const data = client.spamMap.get(message.author.id) || { count: 0, lastMsg: now };
    if (now - data.lastMsg < 5000) {
      data.count++;
      if (data.count > 5) {
        await message.delete().catch(() => {});
        await message.member.timeout(60 * 1000, 'مكافحة سبام');
        await logAction(`🚫 تم توقيف ${message.author.tag} بسبب السبام.`);
        return;
      }
    } else {
      data.count = 1;
    }
    data.lastMsg = now;
    client.spamMap.set(message.author.id, data);
  }
});

// ---------- تشغيل البوت ----------
client.login(config.token);
