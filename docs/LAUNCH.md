# Чек-лист публичного запуска Iventz

[Страницы для посетителей](../lib/policies.tsx) · [Проверка обработки данных](technical/PRIVACY.md) · [Тест требований](../tests/launch.test.ts)

Три задачи перед тем, как звать людей: перевести Google OAuth из Testing в Production, подключить свой SMTP в Supabase и убедиться, что `/privacy` и `/terms` проходят проверку Google. Шаги идут в порядке выполнения. Каждый опирается на официальную документацию по состоянию на 23 декабря 2026 года. Названия кнопок в консолях со временем меняются, поэтому рядом стоит ссылка на источник.

Изменения в Google Cloud, Supabase, Vercel и у регистратора домена делает только владелец. Из репозитория они не выполняются.

## Что уже проверено на сайте

Проверка 23 декабря 2026 года, без входа в аккаунт, запросами к `https://iventz.vercel.app` и к публичным адресам Supabase Auth.

| Что | Результат |
|---|---|
| `/`, `/privacy`, `/terms` | Отвечают 200 без входа и без редиректов. Страницы политик не закрыты от индексации. |
| Ссылки на главной | В подвале есть `/privacy` и `/terms`. Это те же адреса, что нужно указать в Google. |
| Описание продукта на главной | Видимого текста о назначении сайта не было, только лента и скрытый заголовок. Этот PR добавляет описание в подвал. |
| Google в Supabase | Провайдер включён. Запрашиваются только `email` и `profile`. Адрес возврата `https://wyghswpvmdaxkquzuyql.supabase.co/auth/v1/callback`. |
| Экран Google | Показывает «to continue to wyghswpvmdaxkquzuyql.supabase.co», то есть имя и логотип Iventz пользователю не видны. |
| Вход по почте | Включён с подтверждением. На сайте стоит подсказка «During development, email sign-in is available to the Iventz team only», значит `NEXT_PUBLIC_TEAM_EMAIL_ONLY=true`. |
| `/privacy` | Данные Google были описаны одним абзацем без хранения, передачи и удаления. Этот PR добавляет раздел [Google user data](../lib/policies.tsx). |

Не проверено, потому что нужен доступ владельца: статус публикации и поля Branding в Google Cloud, список Redirect URLs и настройки SMTP в Supabase, переменные Vercel, полный вход внешним аккаунтом Google и доставка письма на внешний адрес.

## Шаг 0. Реши вопрос с доменом

Сайт работает на `iventz.vercel.app`. От домена зависят сразу три вещи.

- **Письма.** Почтовым сервисам нужен домен, в DNS которого ты добавишь записи SPF и DKIM. У `iventz.vercel.app` нет управления DNS. Без своего домена остаётся только запасной вариант через Gmail из шага 2.
- **Проверка бренда Google.** Google требует, чтобы главная страница находилась на [подтверждённом домене, которым ты владеешь](https://support.google.com/cloud/answer/15549049). `vercel.app` входит в [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), поэтому `iventz.vercel.app` считается отдельным доменом, и он уже подтверждён в Search Console файлом из [public](../public/google27b2a2376eb7a201.html). Скорее всего этого хватит, но гарантии нет. Google [советует](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance) не полагаться на общий домен провайдера.
- **Экран согласия.** Пока проверка бренда не пройдена, Google показывает адрес Supabase вместо названия. Свой адрес вроде `auth.example.com` даёт только [Custom Domain в Supabase](https://supabase.com/docs/guides/platform/custom-domains). Это платное дополнение для платных тарифов.

Рекомендация: купи домен до запуска. Если покупаешь:

1. Добавь его в Vercel: **Project → Settings → Domains → Add Domain**, затем внеси у регистратора записи, которые покажет Vercel. [Инструкция Vercel](https://vercel.com/docs/domains/working-with-domains/add-a-domain).
2. В Vercel задай `IVENTZ_SITE_URL=https://<домен>` для Production и пересобери проект. От этой переменной зависят канонические ссылки и sitemap.
3. В Search Console добавь ресурс для нового домена и подтверди его. [Способы подтверждения](https://support.google.com/webmasters/answer/9008080).
4. Дальше во всех шагах подставляй новый домен вместо `iventz.vercel.app`.

Без своего домена шаги 1, 3 и 4 выполнимы уже сейчас.

## Шаг 1. Google OAuth: из Testing в Production

Проект `dazzling-plate-456610-k3`, клиент **Iventz Web**. Общая схема описана в [руководстве Supabase по Google](https://supabase.com/docs/guides/auth/social-login/auth-google).

Что важно понимать заранее:

- Iventz запрашивает только `openid`, `email` и `profile`. Это не чувствительные области доступа, поэтому [полная проверка приложения не обязательна](https://support.google.com/cloud/answer/13463073). Демо-видео и оценка безопасности не нужны.
- Для таких областей Google [делает исключение](https://support.google.com/cloud/answer/15549945) и в режиме Testing: войти может любой аккаунт, без списка тестировщиков и без предупреждения. То есть вход внешних пользователей уже может работать. Перевод в Production всё равно нужен: Google требует, чтобы рабочий проект имел статус In production.
- Название и логотип на экране согласия появятся только после [проверки бренда](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification). Обычно она автоматическая и занимает минуты, при ручном разборе 2–3 рабочих дня.

### 1.1. Заполни Branding

Открой [Branding](https://console.cloud.google.com/auth/branding?project=dazzling-plate-456610-k3). Требования к полям перечислены в [справке Google](https://support.google.com/cloud/answer/15549049).

| Поле | Значение |
|---|---|
| App name | `Iventz` |
| User support email | `anordgame@gmail.com`. Этот адрес увидят пользователи, его нужно читать. |
| App logo | [google-oauth-logo.png](assets/google-oauth-logo.png), квадрат 120×120, PNG меньше 1 МБ |
| Application home page | `https://iventz.vercel.app/` |
| Application privacy policy link | `https://iventz.vercel.app/privacy` |
| Application terms of service link | `https://iventz.vercel.app/terms` |
| Authorized domains | `iventz.vercel.app` и `wyghswpvmdaxkquzuyql.supabase.co` |
| Developer contact information | `anordgame@gmail.com`. Сюда Google пишет о проверке. |

Нажми **Save**. Адрес политики должен буква в букву совпадать со ссылкой в подвале главной. Домен Supabase нужен в списке, потому что на нём находится адрес возврата клиента. Сначала добавь домены, потом ссылки.

### 1.2. Проверь Data Access

Открой [Data Access](https://console.cloud.google.com/auth/scopes?project=dazzling-plate-456610-k3). В списке должны быть только `openid`, `.../auth/userinfo.email` и `.../auth/userinfo.profile`. Если есть другие, удали их через **Add or remove scopes** и сохрани. Любая чувствительная область запускает долгую проверку.

### 1.3. Убери тестовые адреса из клиента

Открой [Clients](https://console.cloud.google.com/auth/clients?project=dazzling-plate-456610-k3) → **Iventz Web**.

1. В **Authorized redirect URIs** оставь `https://wyghswpvmdaxkquzuyql.supabase.co/auth/v1/callback`.
2. В **Authorized JavaScript origins** удали `http://127.0.0.1:3107` и `http://localhost:3107`, оставь `https://iventz.vercel.app`. Google [запрещает](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance) тестовые адреса в рабочем клиенте и требует HTTPS. Локальный вход при этом продолжит работать: Iventz отправляет пользователя на Google через Supabase, а не через JavaScript-кнопку Google, поэтому origins не используются.
3. Нажми **Save**.

Google также рекомендует отдельный проект для разработки. Для пилота достаточно одного рабочего проекта. Отдельный понадобится, если появится вторая база Supabase.

### 1.4. Опубликуй приложение

1. Открой [Audience](https://console.cloud.google.com/auth/audience?project=dazzling-plate-456610-k3).
2. Убедись, что **User type** равен **External**.
3. Под **Publishing status** нажми **Publish app** и подтверди в диалоге.
4. Статус должен смениться на **In production**. Список тестовых пользователей больше не действует.

### 1.5. Пройди проверку бренда

1. Вернись в [Branding](https://console.cloud.google.com/auth/branding?project=dazzling-plate-456610-k3) и нажми **Verify Branding**. Пока идёт проверка, поля менять нельзя.
2. Если статус **Ready to publish**, нажми **Publish branding**. Результат действует 7 дней, потом проверку придётся запускать заново.
3. Если статус **Need to fix issues**, открой **View issues**. Частые причины и решения:

| Замечание | Что сделать |
|---|---|
| Домен не подтверждён | Открой [Search Console](https://search.google.com/search-console) под тем же аккаунтом, что владеет проектом, и подтверди ресурс. |
| Главная не описывает приложение или нет ссылки на политику | Проверь, что этот PR задеплоен: в подвале главной есть описание и ссылка Privacy Policy. |
| Адрес политики отличается от ссылки на главной | Приведи поле в Branding к `https://iventz.vercel.app/privacy` без завершающего слэша и параметров. |
| Домен не принадлежит тебе (`vercel.app` или `supabase.co`) | Выбери **I believe the issues found are incorrect. Request additional review** и объясни, что это поддомены из Public Suffix List. Если отказ повторится, переходи на свой домен из шага 0. Для `supabase.co` решением служит Custom Domain в Supabase. |

4. Ответы Google приходят на адреса из Developer contact information и User support email. Проверяй почту, включая спам. Статус виден в [Verification Center](https://console.cloud.google.com/auth/verification?project=dazzling-plate-456610-k3).

Без пройденной проверки бренда вход работает, но пользователь видит адрес Supabase вместо названия Iventz.

### 1.6. Проверь вход

В окне инкогнито, аккаунтом Google, которого нет ни в тестовых пользователях, ни в команде Supabase:

1. Открой карточку события на `https://iventz.vercel.app`, нажми **Sign in → Continue with Google**.
2. На экране Google не должно быть предупреждения о непроверенном приложении. После проверки бренда там стоит Iventz и логотип.
3. После согласия открывается та же карточка, в шапке виден аватар.
4. Повтори и нажми **Cancel** на экране Google. Сайт должен предложить вернуться в ленту.

## Шаг 2. Свой SMTP в Supabase

Встроенная почта Supabase [не предназначена для продакшена](https://supabase.com/docs/guides/auth/auth-smtp): она пишет только участникам команды проекта и отправляет 2 письма в час на любом тарифе. Пока она включена, вход по почте для посторонних не работает.

### 2.1. Выбери сервис

Supabase работает с любым SMTP. В его списке Resend, AWS SES, Postmark, SendGrid, ZeptoMail и Brevo. Ниже шаги для Resend: у него есть [готовая инструкция для Supabase](https://resend.com/docs/send-with-supabase-smtp), а бесплатный тариф даёт [100 писем в день и 3 000 в месяц](https://resend.com/docs/knowledge-base/account-quotas-and-limits). Для пилота на 40 читателей этого хватает.

Учти: Resend хранит данные аккаунта и журналы писем [в США](https://resend.com/docs/dashboard/domains/regions) даже при отправке из Ирландии. Новый поставщик получает адреса почты участников, поэтому он добавлен в шаг 4.

### 2.2. Подготовь домен отправителя в Resend

1. Зарегистрируйся на [resend.com](https://resend.com).
2. **Domains → Add Domain**. Укажи поддомен только для писем входа, например `auth.<домен>`. Supabase [советует](https://supabase.com/docs/guides/auth/auth-smtp) не смешивать письма входа с рассылками. Регион выбери **Ireland (eu-west-1)**.
3. Resend покажет записи DNS для SPF и DKIM. Добавь их у регистратора или в Vercel Domains и нажми **Verify**. Дождись статуса **Verified**.
4. Добавь запись DMARC: TXT для `_dmarc.<домен>` со значением `v=DMARC1; p=none; rua=mailto:anordgame@gmail.com`.
5. **API Keys → Create API Key**, права **Sending access**, домен только этот. Ключ показывается один раз. Не клади его в репозиторий и в переменные Vercel, он нужен только Supabase.
6. В настройках домена выключи отслеживание кликов и открытий. Оно [подменяет ссылку входа](https://supabase.com/docs/guides/deployment/going-into-prod), и вход ломается.

### 2.3. Включи SMTP в Supabase

Открой [Authentication → Emails → SMTP Settings](https://supabase.com/dashboard/project/wyghswpvmdaxkquzuyql/auth/smtp) и включи **Enable Custom SMTP**.

| Поле | Значение |
|---|---|
| Sender email | `no-reply@auth.<домен>` |
| Sender name | `Iventz` |
| Host | `smtp.resend.com` |
| Port number | `465` |
| Username | `resend` |
| Password | ключ API из Resend |
| Minimum interval per user | оставь 60 секунд |

Нажми **Save changes**. После включения через Dashboard лимит становится [30 писем в час](https://supabase.com/docs/guides/auth/auth-smtp).

### 2.4. Проверь лимиты и шаблон

1. Открой [Authentication → Rate Limits](https://supabase.com/dashboard/project/wyghswpvmdaxkquzuyql/auth/rate-limits). Строка об отправке писем должна показывать 30 в час. Для пилота оставь так: при 100 письмах в день у Resend больший лимит не поможет. [Справка по лимитам](https://supabase.com/docs/guides/auth/rate-limits).
2. Открой [Authentication → Emails → Templates](https://supabase.com/dashboard/project/wyghswpvmdaxkquzuyql/auth/templates), шаблон **Magic Link**. Оставь короткий текст на английском с одной ссылкой `{{ .ConfirmationURL }}`, без картинок и рекламных фраз. Так письмо реже попадает в спам. [Шаблоны писем](https://supabase.com/docs/guides/auth/auth-email-templates).
3. В настройках провайдера Email в [Sign In / Providers](https://supabase.com/dashboard/project/wyghswpvmdaxkquzuyql/auth/providers) проверь срок действия ссылки: 900 секунд. На сайте написано «The link expires in 15 minutes».
4. Открой [URL Configuration](https://supabase.com/dashboard/project/wyghswpvmdaxkquzuyql/auth/url-configuration). **Site URL** равен `https://iventz.vercel.app`. В **Redirect URLs** есть точный адрес `https://iventz.vercel.app/auth/callback`. Адреса `http://127.0.0.1:3107/auth/callback` и `http://localhost:3107/auth/callback` можно оставить для разработки. Шаблоны со звёздочкой для рабочего сайта [не рекомендуются](https://supabase.com/docs/guides/auth/redirect-urls).

### 2.5. Сними ограничение на сайте

1. В Vercel: **Project → Settings → Environment Variables**. Для Production задай `NEXT_PUBLIC_TEAM_EMAIL_ONLY=false`. Убедись, что `NEXT_PUBLIC_GOOGLE_AUTH=true`.
2. Запусти новый деплой. Переменные `NEXT_PUBLIC_` попадают в сборку, без пересборки подсказка останется.
3. В окне инкогнито открой **Sign in**. Строки «During development, email sign-in is available to the Iventz team only» быть не должно.

### 2.6. Проверь доставку

1. Введи адрес, которого нет в команде Supabase. Лучше проверить Gmail, Outlook и почту JKU.
2. Письмо приходит от `Iventz <no-reply@auth.<домен>>` в течение минуты и лежит во входящих.
3. В Gmail открой **Show original**. У SPF, DKIM и DMARC должно стоять PASS.
4. Открой ссылку в том же браузере. Должна открыться карточка, с которой начался вход.
5. Запроси ссылку повторно раньше чем через минуту. Сайт должен показать «Too many attempts. Please wait before requesting another link.»
6. В Resend открой **Emails** и проверь статус **Delivered**.

Если письмо в спаме, проверь записи DNS и шаблон. Если ссылка сразу «expired», её мог открыть почтовый сканер: университетские фильтры переходят по ссылкам заранее. Supabase описывает [обходной путь](https://supabase.com/docs/guides/auth/auth-email-templates) через промежуточную страницу с кнопкой. В Iventz он не реализован. Таким пользователям предложи вход через Google.

### Запасной вариант без своего домена

Gmail отдаёт письма через `smtp.gmail.com`, порт 465 или 587, с именем `anordgame@gmail.com` и [паролем приложения](https://support.google.com/accounts/answer/185833). Для пароля нужна двухэтапная проверка в аккаунте Google. [Параметры SMTP](https://support.google.com/a/answer/176600), [лимит 500 писем в день](https://support.google.com/mail/answer/22839).

Это временная мера на первые недели. Письма входа уходят с личного адреса, Google не рекомендует пароли приложений, а при всплеске регистраций ящик могут заблокировать. В списке сервисов Supabase этого варианта нет.

## Шаг 3. Страницы privacy и terms для Google

Требования взяты из [справки по Branding](https://support.google.com/cloud/answer/15549049), [руководства по проверке бренда](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) и [политики пользовательских данных](https://developers.google.com/terms/api-services-user-data-policy).

| Требование Google | Состояние |
|---|---|
| Главная открыта без входа | Выполнено. |
| Главная описывает назначение приложения и не сводится к форме входа | Исправлено в этом PR: описание в подвале каждой страницы. |
| На главной есть ссылка на политику, та же, что в консоли | Выполнено. В консоль внеси адрес из шага 1.1. |
| Политика находится на том же домене, что и главная | Выполнено. |
| Политика описывает, как приложение получает, использует, хранит и передаёт данные Google | Исправлено в этом PR: раздел **Google user data** на `/privacy#google`. |
| Использование данных соответствует Limited Use | Исправлено в этом PR: прямое заявление и запреты на рекламу, продажу и обучение моделей. |
| Уведомление о данных видно в интерфейсе | Выполнено. В окне входа есть ссылки на Terms и Privacy и пояснение под кнопкой Google. |
| Политика актуальна | Дата редакции обновлена на 23 декабря 2026 года. |
| Условия использования | Необязательны для Google. `/terms` доступна, в неё добавлено, как отозвать доступ Google. |

Что добавлено в текст для посетителей:

- какие данные Google передаёт: идентификатор, почта и признак её подтверждения, имя, ссылка на фото;
- что Iventz не запрашивает Calendar, Gmail, контакты и Drive;
- для чего данные используются и для чего нет;
- где хранятся: Supabase Auth во Франкфурте, без токенов Google в базе;
- кому передаются: только Supabase как обработчику;
- как удалить аккаунт и как отозвать доступ в [аккаунте Google](https://myaccount.google.com/connections).

Тест [launch.test.ts](../tests/launch.test.ts) следит, чтобы эти пункты не исчезли при правках. Если Iventz начнёт запрашивать другие данные Google или передавать их новому поставщику, сначала обнови раздел и дату, потом код.

Отдельный риск: в Impressum и в политике указан город без почтового адреса. Google этого не требует. Требования австрийского права разобраны в [проверке обработки данных](technical/PRIVACY.md).

## Шаг 4. Обнови политику под выбранного поставщика почты

После шага 2 письма входа идут через нового обработчика, а в `/privacy` сейчас сказано, что почту доставляет Supabase.

1. В [lib/policies.tsx](../lib/policies.tsx), раздел `providers`, замени слова о доставке писем через Supabase на выбранный сервис, его страну обработки и ссылку на его политику.
2. Обнови дату в [lib/site.ts](../lib/site.ts).
3. Прими условия обработки данных поставщика и сохрани копию.

## Шаг 5. Итоговая проверка перед приглашением людей

- [ ] В Google Auth Platform статус **In production**, бренд опубликован либо отправлен на проверку.
- [ ] Внешний аккаунт Google входит без предупреждения и возвращается на карточку.
- [ ] Письмо входа доходит на внешний адрес, SPF, DKIM и DMARC проходят.
- [ ] Подсказка об ограничении почты на сайте исчезла.
- [ ] `/privacy#google` открывается на рабочем сайте, дата редакции новая.
- [ ] В `/privacy` назван реальный поставщик почты.
- [ ] Вход проверен на телефоне и на втором устройстве.
- [ ] Пройден [чек-лист безопасности Supabase](https://supabase.com/docs/guides/security/production-checklist): MFA у владельца, RLS, лимиты.
- [ ] Учтено, что проект на бесплатном тарифе Supabase [ставится на паузу](https://supabase.com/docs/guides/deployment/going-into-prod) после 7 дней низкой активности и не даёт скачать резервные копии.
- [ ] Пройдена [проверка обработки данных](technical/PRIVACY.md).

Если после запуска появятся массовые регистрации ботов, включи [CAPTCHA в Supabase Auth](https://supabase.com/docs/guides/auth/auth-captcha). Для неё нужна доработка формы входа, в текущем коде её нет.
