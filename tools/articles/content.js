// Тексты статей. Сборка: node tools/articles/build.js — пересобирает тело и разметку в site/articles/*.html
// Цены — только из site/index.html (пакеты, калькулятор, поддержка). Поменяли цены там — поменяйте и здесь.
const T = (h, rows) => '<div class="tw"><table><thead><tr>' + h.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(r => '<tr>' + r.map((x, i) => '<td' + (h[i] ? ' data-l="' + h[i] + '"' : '') + '>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
// data-l — подпись колонки: на телефоне строки таблицы показываются карточками, и подпись стоит перед значением
const UL = a => '<ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
const OL = a => '<ol>' + a.map(x => '<li>' + x + '</li>').join('') + '</ol>';

module.exports = {
'skolko-stoit-sait-ru': {
 body: `
<p class="note"><b>Коротко.</b> Сайт-визитка — от 400&nbsp;$, лендинг под рекламу — от 700&nbsp;$, Telegram-бот для заявок — от 300&nbsp;$, каждый за 7 дней. Сайт с личным кабинетом, оплатой или интеграциями считается по задаче: точную цифру называю после короткого разговора.</p>
<h2>Из чего складывается цена</h2>
<p>Цена сайта — это не «сколько страниц», а сколько работы нужно, чтобы сайт приводил клиентов. Её задают шесть вещей.</p>
${OL(['<b>Объём.</b> Одна страница с пятью блоками и каталог на сорок позиций — разные проекты, даже если оба называются «сайт».',
 '<b>Дизайн.</b> Готовый шаблон дешевле, но выглядит как у соседа. Свой дизайн дороже, зато выделяет вас и строится вокруг вашего клиента.',
 '<b>Функции.</b> Форма заявки входит в любой пакет. Личный кабинет, онлайн-оплата и админ-панель — отдельная работа, и именно они сильнее всего двигают цену.',
 '<b>Тексты и фото.</b> Если они готовы, работа идёт быстрее. Если нет — их нужно написать и подобрать, это тоже время.',
 '<b>Интеграции.</b> Заявки в CRM, письма клиентам, синхронизация с таблицей — каждая связка с другим сервисом требует настройки и проверки.',
 '<b>Срок.</b> Нормальный срок для пакета — неделя. «Нужно завтра» возможно, но это работа в ночь и другая цена.'])}
<h2>Ориентиры по пакетам</h2>
<p>Это мои фиксированные цены: известны до начала работы и не растут по ходу, если задача не меняется.</p>
${T(['Формат', 'Что внутри', 'Срок', 'Цена'], [
 ['Сайт-визитка', 'Одна страница: кто вы, что предлагаете, как связаться. Адаптив, форма заявки, базовая аналитика', '7 дней', 'от 400 $'],
 ['Лендинг под рекламу', 'Страница под один оффер: сильный первый экран, доказательства, форма, метрики и подключение рекламы', '7 дней', 'от 700 $'],
 ['Telegram-бот для заявок', 'Принимает заявки, отвечает на частые вопросы, присылает вам уведомления', '7 дней', 'от 300 $'],
 ['Сайт или сервис под задачу', 'Личный кабинет, оплата, каталог, интеграции — по вашему сценарию', 'по плану', 'после разговора']])}
<h2>Сколько добавляют функции</h2>
<p>Если пакета мало, к нему добавляются функции. Вилки ниже — те же, что в калькуляторе на главной странице.</p>
${T(['Функция', 'Добавляет к цене'], [
 ['Личный кабинет', '300–700 $'], ['Онлайн-оплата', '200–500 $'], ['Админ-панель', '400–900 $'],
 ['Интеграции (CRM, почта)', '200–600 $'], ['Аналитика и реклама', '150–400 $'], ['Несколько языков', '150–350 $']])}
<p>Разброс внутри вилки зависит от деталей: оплата одним способом и подписка с возвратами — разная работа.</p>
<h2>Расходы, о которых забывают</h2>
${UL(['<b>Домен.</b> Адрес вида имя.com — обычно 10–20 $ в год у регистратора.',
 '<b>Хостинг.</b> Для визитки и лендинга часто хватает бесплатного статического хостинга; сервисам с базой данных нужен платный сервер.',
 '<b>Поддержка.</b> Обновления, резервные копии, мелкие правки. У меня — от 50 $ в месяц и только по желанию.',
 '<b>Трафик.</b> Сайт сам по себе клиентов не приводит: нужны реклама, поиск или соцсети. Бюджет на рекламу закладывайте отдельно.'])}
<h2>Что проверить до оплаты</h2>
<p>Эти вопросы стоит задать любому исполнителю — и получить ответы письменно.</p>
${UL(['Что входит в цену: адаптив под телефон, форма заявки, аналитика, подключение домена?',
 'Сколько кругов правок включено? У меня — 2 на каждый этап, дополнительные согласуем заранее.',
 'Кому принадлежат код, домен и доступы после оплаты? Должно быть — вам.',
 'Как устроена оплата? Безопасный вариант — по этапам: у меня 50 % до начала, остальное по готовности.',
 'Есть ли договор со сроками и результатом?',
 'Что будет после запуска и сколько стоит поддержка?'])}
<h2>Почему дешёвый сайт часто выходит дороже</h2>
<p>По данным Google, больше половины посетителей с телефона уходят, если страница грузится дольше трёх секунд. Медленный или неудобный на телефоне сайт теряет заявки каждый день, а реклама на такой сайт сжигает бюджет. Переделка почти всегда дороже, чем сделать нормально с первого раза.</p>
<h2>Как узнать точную цену</h2>
<p>Опишите задачу своими словами: что продаёте, кому и какой результат нужен. Я задам пару уточняющих вопросов и пришлю оценку: сроки, этапы и стоимость.</p>`,
 faq: [['Можно ли сделать сайт дешевле 400 $?', 'Можно на конструкторе своими силами. Пакет за 400 $ — это свой дизайн, адаптив, форма заявки и аналитика под ключ, без подписки на конструктор.'],
  ['Сколько стоит поддержка после запуска?', 'От 50 $ в месяц: мониторинг, обновления и мелкие правки. Подключается по желанию.'],
  ['Нужно ли платить всю сумму сразу?', 'Нет. 50 % до начала работы, остальное — по готовности этапов.'],
  ['Сколько стоит добавить английскую версию?', 'По калькулятору — 150–350 $ в зависимости от объёма текста.']],
},

'website-cost-en': {
 body: `
<p class="note"><b>In short.</b> A business card site starts at $400, an ad landing page at $700 and a Telegram lead bot at $300, each delivered in 7 days. Sites with accounts, payments or integrations are priced per task — I name the exact figure after a short call.</p>
<h2>What drives the price</h2>
<p>A website’s price isn’t about the number of pages. It’s about how much work it takes for the site to bring you clients. Six things matter.</p>
${OL(['<b>Scope.</b> A one-page site with five sections and a forty-item catalog are different projects, even if both are called “a website”.',
 '<b>Design.</b> A template is cheaper but looks like everyone else’s. Custom design costs more and is built around your customer.',
 '<b>Features.</b> A request form is in every package. User accounts, online payments and an admin panel are separate work and move the price the most.',
 '<b>Texts and photos.</b> If they are ready, work goes faster. If not, they have to be written and sourced.',
 '<b>Integrations.</b> Leads into a CRM, emails to clients, syncing with a spreadsheet — each link to another service needs setup and testing.',
 '<b>Deadline.</b> A week is a normal timeline for a package. “Tomorrow” is possible, but it means night work and a different price.'])}
<h2>Package benchmarks</h2>
<p>These are my fixed prices: known before work starts and they don’t grow along the way unless the task changes.</p>
${T(['Format', 'What’s inside', 'Timeline', 'Price'], [
 ['Business card site', 'One page: who you are, what you offer, how to reach you. Responsive, request form, basic analytics', '7 days', 'from $400'],
 ['Ad landing page', 'A page for one offer: strong first screen, proof, a form, analytics and ad setup', '7 days', 'from $700'],
 ['Telegram lead bot', 'Collects requests, answers common questions, notifies you', '7 days', 'from $300'],
 ['Custom site or service', 'Accounts, payments, catalog, integrations — built around your scenario', 'per plan', 'after a call']])}
<h2>What features add</h2>
<p>If a package isn’t enough, features are added on top. The ranges below match the calculator on the home page.</p>
${T(['Feature', 'Adds to the price'], [
 ['User account', '$300–700'], ['Online payments', '$200–500'], ['Admin panel', '$400–900'],
 ['Integrations (CRM, email)', '$200–600'], ['Analytics and ads', '$150–400'], ['Multiple languages', '$150–350']])}
<h2>Costs people forget</h2>
${UL(['<b>Domain.</b> An address like name.com is usually $10–20 a year.',
 '<b>Hosting.</b> A card site or landing page often runs on free static hosting; services with a database need a paid server.',
 '<b>Support.</b> Updates, backups, small edits. Mine starts at $50 a month and is optional.',
 '<b>Traffic.</b> A site doesn’t bring clients by itself — ads, search or social media do. Budget for them separately.'])}
<h2>What to check before you pay</h2>
${UL(['What’s included: mobile layout, request form, analytics, domain setup?',
 'How many revision rounds? I include 2 per stage; extra rounds are agreed upfront.',
 'Who owns the code, domain and accounts after payment? It should be you.',
 'How is payment split? The safe way is by stages: 50% upfront, the rest on completion.',
 'Is there a contract with deadlines and deliverables?',
 'What happens after launch, and what does support cost?'])}
<h2>Why a cheap site often costs more</h2>
<p>According to Google, more than half of mobile visitors leave if a page takes longer than three seconds to load. A slow site, or one that’s awkward on a phone, loses requests every day — and ads pointed at it burn budget. Redoing a site almost always costs more than doing it right the first time.</p>
<h2>How to get an exact price</h2>
<p>Describe the task in your own words: what you sell, to whom and what result you need. I’ll ask a couple of questions and send an estimate with timeline, stages and cost.</p>`,
 faq: [['Can I get a website for less than $400?', 'You can build one yourself on a site builder. The $400 package is custom design, mobile layout, a request form and analytics done for you, with no builder subscription.'],
  ['How much is support after launch?', 'From $50 a month: monitoring, updates and small edits. It’s optional.'],
  ['Do I pay everything upfront?', 'No. 50% before work starts, the rest as stages are completed.'],
  ['How much does a second language cost?', 'According to the calculator, $150–350 depending on the amount of text.']],
},

'vizitka-ili-lending-ru': {
 body: `
<p class="note"><b>Коротко.</b> Визитка нужна, чтобы вас нашли и поверили: кто вы, что делаете, как связаться. Лендинг нужен, чтобы продать одну конкретную вещь людям, которых привела реклама. Ведёте рекламу на одну услугу — берите лендинг. Нужно просто присутствие в сети — хватит визитки.</p>
<h2>Что такое сайт-визитка</h2>
<p>Одна страница, которая отвечает на вопрос «кто это и можно ли ему доверять». Её открывают люди, которые уже что-то о вас слышали: от знакомых, из поиска, из соцсетей.</p>
<p>Обычно в визитке есть:</p>
${UL(['первый экран: кто вы и чем полезны — в одной фразе;', 'услуги или направления работы;', 'примеры работ, отзывы, цифры;', 'контакты и короткая форма заявки;', 'адрес и карта, если к вам приходят лично.'])}
<h2>Что такое лендинг</h2>
<p>Страница под одно предложение и одно действие. Человек пришёл по рекламе «стрижка + укладка за 1 500 ₽» — и весь лендинг ведёт его к записи на эту услугу, без отвлечений на остальное.</p>
<p>Классическая структура лендинга:</p>
${OL(['<b>Оффер</b> на первом экране: что получит клиент и почему сейчас.', '<b>Выгоды</b> — не характеристики, а результат для клиента.', '<b>Доказательства:</b> отзывы, кейсы, цифры, гарантии.', '<b>Ответы на возражения:</b> цена, сроки, «а если не подойдёт».', '<b>Форма</b> из двух-трёх полей и одна кнопка.'])}
<h2>Сравнение</h2>
${T(['', 'Визитка', 'Лендинг'], [
 ['Главная задача', 'Познакомить и вызвать доверие', 'Продать одну услугу или товар'],
 ['Откуда люди', 'Рекомендации, поиск, соцсети', 'Платная реклама, рассылки'],
 ['Сколько текста', 'Немного: факты о вас', 'Больше: выгоды, доказательства, возражения'],
 ['Призыв к действию', 'Связаться удобным способом', 'Одна кнопка под один оффер'],
 ['Аналитика', 'Базовая: сколько зашли и откуда', 'Обязательна: какая реклама приносит заявки'],
 ['Срок у меня', '7 дней', '7 дней'], ['Цена у меня', 'от 400 $', 'от 700 $']])}
<h2>Когда нужна визитка</h2>
${UL(['клиенты приходят по сарафанному радио и хотят «проверить» вас перед звонком;', 'у вас несколько услуг, и ни одна не продвигается рекламой отдельно;', 'нужна ссылка для визитки, подписи в почте или профиля в соцсетях.'])}
<h2>Когда нужен лендинг</h2>
${UL(['вы запускаете или уже ведёте рекламу на конкретную услугу;', 'есть сезонное предложение, акция или новый продукт;', 'нужно проверить спрос на идею до того, как вкладываться в большой сайт.'])}
<p>Если услуг несколько и каждую вы продвигаете рекламой, обычно делают визитку как «главную» и по лендингу на каждое направление.</p>
<h2>Частые ошибки</h2>
${UL(['<b>Лендинг про всё сразу.</b> Пять услуг на одной странице — и человек из рекламы не находит ту, ради которой пришёл.',
 '<b>Реклама ведёт на главную.</b> Клиент кликнул на конкретное предложение, а попал на общий рассказ о компании.',
 '<b>Контакты спрятаны.</b> На визитке способ связаться должен быть виден сразу, без прокрутки до конца.',
 '<b>Длинная форма.</b> Каждое лишнее поле снижает число заявок. Имя и способ связи — достаточно.',
 '<b>Нет аналитики.</b> Без неё не видно, какая реклама приносит заявки, а какая сжигает деньги.'])}
<h2>Можно начать с визитки и вырасти?</h2>
<p>Да. Дизайн и код визитки становятся основой: к ней добавляются лендинги под рекламу, страницы услуг, личный кабинет. Платить второй раз за то же самое не придётся.</p>`,
 faq: [['Можно ли запускать рекламу на визитку?', 'Можно, но заявок будет меньше: человек приходит за конкретным предложением, а попадает на общий рассказ. Под рекламу лучше лендинг.'],
  ['Сколько блоков должно быть в лендинге?', 'Столько, сколько нужно, чтобы ответить на вопросы клиента. Обычно 6–10: оффер, выгоды, доказательства, возражения, форма.'],
  ['Что лучше для поиска — визитка или лендинг?', 'Одностраничные сайты в поиске продвигаются слабо. Для поискового трафика нужны отдельные страницы услуг и статьи.'],
  ['Сколько делается визитка и лендинг?', 'У меня — 7 дней каждый, первый вариант показываю через 3 дня.']],
},

'landing-or-card-site-en': {
 body: `
<p class="note"><b>In short.</b> A business card site helps people find and trust you: who you are, what you do, how to reach you. A landing page sells one specific thing to people brought by ads. Running ads for one service — get a landing page. Just need a presence online — a card site is enough.</p>
<h2>What a business card site is</h2>
<p>One page that answers “who is this and can I trust them”. It’s opened by people who already heard of you — from friends, search or social media.</p>
${UL(['first screen: who you are and how you help, in one sentence;', 'services or areas of work;', 'work samples, reviews, numbers;', 'contacts and a short request form;', 'address and map if clients visit you.'])}
<h2>What a landing page is</h2>
<p>A page for one offer and one action. Someone clicked an ad for “haircut and styling for $25” — and the whole page leads them to book exactly that, with no distractions.</p>
${OL(['<b>Offer</b> on the first screen: what the client gets and why now.', '<b>Benefits</b> — results for the client, not specs.', '<b>Proof:</b> reviews, cases, numbers, guarantees.', '<b>Answers to objections:</b> price, timing, “what if it doesn’t fit”.', '<b>A form</b> with two or three fields and one button.'])}
<h2>Side by side</h2>
${T(['', 'Card site', 'Landing page'], [
 ['Main job', 'Introduce you and build trust', 'Sell one service or product'],
 ['Where visitors come from', 'Referrals, search, social', 'Paid ads, newsletters'],
 ['Amount of text', 'Little: facts about you', 'More: benefits, proof, objections'],
 ['Call to action', 'Get in touch any way', 'One button for one offer'],
 ['Analytics', 'Basic: how many and from where', 'Essential: which ads bring requests'],
 ['My timeline', '7 days', '7 days'], ['My price', 'from $400', 'from $700']])}
<h2>When you need a card site</h2>
${UL(['clients come by word of mouth and want to “check you out” before calling;', 'you offer several services and none is advertised separately;', 'you need a link for business cards, your email signature or social profiles.'])}
<h2>When you need a landing page</h2>
${UL(['you run or plan ads for a specific service;', 'you have a seasonal offer, a promotion or a new product;', 'you want to test demand for an idea before investing in a big site.'])}
<p>If you advertise several services, the usual setup is a card site as the “home” and a landing page per service.</p>
<h2>Common mistakes</h2>
${UL(['<b>A landing page about everything.</b> Five services on one page, and the visitor from the ad can’t find the one they came for.',
 '<b>Ads pointing to the home page.</b> The client clicked a specific offer and landed on a general story about the company.',
 '<b>Hidden contacts.</b> On a card site, the way to reach you should be visible without scrolling.',
 '<b>A long form.</b> Every extra field cuts requests. Name and contact are enough.',
 '<b>No analytics.</b> Without it you can’t see which ads bring requests and which burn money.'])}
<h2>Can I start with a card site and grow?</h2>
<p>Yes. Its design and code become the base: landing pages, service pages and user accounts are added on top. You don’t pay twice for the same thing.</p>`,
 faq: [['Can I run ads to a card site?', 'You can, but you’ll get fewer requests: people come for a specific offer and land on a general story. A landing page works better for ads.'],
  ['How many sections should a landing page have?', 'As many as it takes to answer the client’s questions — usually 6–10: offer, benefits, proof, objections, form.'],
  ['Which is better for search?', 'One-page sites rank weakly. Search traffic needs separate service pages and articles.'],
  ['How long does each take?', 'With me, 7 days each; I show the first version after 3 days.']],
},

'telegram-bot-dlya-biznesa-ru': {
 body: `
<p class="note"><b>Коротко.</b> Бот окупается, когда клиенты уже пишут вам в мессенджеры, вопросы повторяются, а заявки теряются между чатами и почтой. Простой бот для заявок — от 300&nbsp;$ и 7 дней. Если обращений мало и каждое уникально, бот пока не нужен.</p>
<h2>Признаки, что бот окупится</h2>
${UL(['вы отвечаете на одни и те же вопросы по несколько раз в день: цены, адрес, сроки, «как записаться»;',
 'заявки приходят в личку, в WhatsApp, на почту — и часть теряется;',
 'клиенты пишут вечером и в выходные, а отвечать некому;',
 'запись на время ведётся вручную в блокноте или таблице;',
 'нужно напоминать о визите, оплате или продлении.'])}
<h2>Что умеет бот</h2>
${T(['Задача', 'Без бота', 'С ботом'], [
 ['Заявки', 'В разных чатах, часть теряется', 'Все в одном месте, вам приходит уведомление'],
 ['Частые вопросы', 'Отвечаете вручную', 'Ответ за секунду, круглосуточно'],
 ['Запись на время', 'Переписка и блокнот', 'Клиент сам выбирает свободное время'],
 ['Каталог и заказ', 'Фото в чате и уточнения', 'Каталог с кнопками и корзиной'],
 ['Оплата', 'Перевод по номеру и проверка', 'Оплата внутри Telegram через подключённого провайдера'],
 ['Напоминания', 'Пишете каждому сами', 'Бот напоминает автоматически']])}
<p>Заявки из бота можно отправлять в CRM, Google-таблицу или на почту — тогда ничего не придётся переносить руками.</p>
<h2>Когда бот не нужен</h2>
${UL(['обращений несколько в неделю — проще отвечать лично;', 'каждый разговор уникален и требует долгой консультации;', 'ваши клиенты не пользуются Telegram — тогда начните с формы на сайте.'])}
<h2>Как запустить бота</h2>
${OL(['<b>Сценарии.</b> Записываем, о чём клиенты пишут чаще всего и чем должен закончиться разговор: заявкой, записью или оплатой.',
 '<b>Прототип диалога.</b> Показываю, какие кнопки и сообщения увидит клиент — до разработки.',
 '<b>Разработка.</b> Бот, уведомления вам, админка, если нужно менять тексты самостоятельно.',
 '<b>Проверка.</b> Прогоняем на знакомых и первых клиентах, правим места, где люди путаются.',
 '<b>Запуск.</b> Ссылка на бота на сайте, в соцсетях, в подписи и на визитке.'])}
<h2>Сколько стоит</h2>
<p>Бот для заявок — от 300 $ и 7 дней по фиксированной цене. Запись, каталог, оплата и интеграции считаются после короткого разговора: точную цифру называю после разговора. Поддержка после запуска — от 50 $ в месяц, по желанию.</p>
<h2>Частая ошибка</h2>
<p>Сделать бота «умнее человека» с первого дня. Лучше запустить простую версию за неделю, посмотреть, о чём реально спрашивают клиенты, и добавлять функции по данным.</p>`,
 faq: [['Нужен ли отдельный сервер для бота?', 'Боту нужно где-то работать. Стоимость размещения я включаю в оценку заранее, чтобы не было сюрпризов.'],
  ['Можно ли принимать оплату прямо в боте?', 'Да, Telegram поддерживает платежи через подключённых платёжных провайдеров.'],
  ['Смогу ли я сам менять тексты и цены?', 'Да, если добавить админ-панель: тексты, цены и расписание меняются без программиста.'],
  ['Можно ли подключить бота к CRM?', 'Да. Заявки уходят в CRM, таблицу или на почту автоматически.']],
},

'telegram-bot-for-business-en': {
 body: `
<p class="note"><b>In short.</b> A bot pays off when clients already message you, questions repeat and requests get lost between chats and email. A simple lead bot is from $300 and takes 7 days. If you get few messages and each one is unique, you don’t need a bot yet.</p>
<h2>Signs a bot will pay off</h2>
${UL(['you answer the same questions several times a day: prices, address, timing, “how do I book”;',
 'requests arrive in DMs, WhatsApp and email — and some get lost;',
 'clients write in the evening and at weekends, and nobody answers;',
 'bookings are kept by hand in a notebook or spreadsheet;',
 'you need to remind people about visits, payments or renewals.'])}
<h2>What a bot can do</h2>
${T(['Task', 'Without a bot', 'With a bot'], [
 ['Requests', 'Scattered across chats, some lost', 'All in one place, you get a notification'],
 ['Common questions', 'You answer by hand', 'Answered in a second, 24/7'],
 ['Booking', 'Back-and-forth and a notebook', 'The client picks a free slot'],
 ['Catalog and orders', 'Photos in chat and clarifications', 'A catalog with buttons and a cart'],
 ['Payment', 'Bank transfer and manual checks', 'Payment inside Telegram via a connected provider'],
 ['Reminders', 'You message everyone yourself', 'The bot reminds automatically']])}
<p>Requests from the bot can go straight to your CRM, a Google Sheet or email — no copying by hand.</p>
<h2>When you don’t need a bot</h2>
${UL(['you get a few messages a week — answering in person is simpler;', 'every conversation is unique and needs a long consultation;', 'your clients don’t use Telegram — start with a form on your website.'])}
<h2>How to launch one</h2>
${OL(['<b>Scenarios.</b> We list what clients ask most and how the conversation should end: a request, a booking or a payment.',
 '<b>Dialogue prototype.</b> I show the buttons and messages the client will see — before development.',
 '<b>Development.</b> The bot, notifications to you, and an admin panel if you want to edit texts yourself.',
 '<b>Testing.</b> We run it with friends and first clients and fix the places where people get confused.',
 '<b>Launch.</b> A link to the bot on your website, social media, email signature and business card.'])}
<h2>How much it costs</h2>
<p>A lead bot is from $300 and 7 days at a fixed price. Booking, catalogs, payments and integrations are priced after a short call, and I name the exact figure after the call. Support after launch is from $50 a month and optional.</p>
<h2>A common mistake</h2>
<p>Trying to make the bot “smarter than a person” on day one. It’s better to launch a simple version in a week, see what clients actually ask, and add features based on data.</p>`,
 faq: [['Does a bot need its own server?', 'A bot has to run somewhere. I include hosting costs in the estimate upfront so there are no surprises.'],
  ['Can I take payments inside the bot?', 'Yes, Telegram supports payments through connected payment providers.'],
  ['Can I edit texts and prices myself?', 'Yes, with an admin panel you can change texts, prices and schedules without a developer.'],
  ['Can the bot connect to a CRM?', 'Yes. Requests go to your CRM, a spreadsheet or email automatically.']],
},
};
