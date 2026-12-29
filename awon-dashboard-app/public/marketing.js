/* Awon dashboard: Marketing tab (source-level performance for the marketing team). EN/AR, all computed in the browser. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

// ---------------- strings ----------------
const T = {
  en: {
    stLegend: 'Colour code against the target: green on target, amber within 10%, red more than 10% off. Cost per lead is compared with the month target (budget ÷ target leads).',
    winTitle: 'Winning ads', winSub: 'Lowest cost per platform lead among lead-gen ads in the selected period', winLoading: 'Loading ad previews…', winNone: 'No ad qualified yet in this period.', winErr: 'Could not load ad previews', winMeta: 'Meta', winTiktok: 'TikTok', winSnapchat: 'Snapchat', winCpl: 'Cost per lead', winSpend: 'Spend', winLeads: 'Leads', winAvg: 'platform average', winMin: m => `Ads with at least ${m} spend`, winMerged: n => `${n} ads, same creative`, winNoThumb: 'No preview', winNote: 'Previews come straight from the ad platforms and refresh every 30 minutes. Same creative running in several ad sets or cities is combined. Meta leads count website leads and WhatsApp conversations.',
    insights: 'What changed and what to do', insightsSub: (a, b) => `Selected period compared with ${b}`,
    noInsights: 'No big moves against the previous period. Keep budgets steady and keep testing creatives.',
    referral: 'Referral', refLeads: 'Referral leads', refShare: 'Share of all leads', refPickups: 'Pickups', refRate: 'Pickup rate', refKg: 'Kg collected',
    refNote: 'Referral = Odoo leads from the sources Referral, Referral-new and family_friends (Odoo counts, not scaled to the Daily sheet). Pickups and kg are leads created in the period that reached Won. They also stay inside Organic above. There is no website visit data for referrals yet.',
    refNone: 'No referral leads in this period.', refDaily: 'Referral leads per day', pickupRate: 'Pickup rate', kg: 'Kg', pickups: 'Pickups',
    paid: 'Paid ads', organic: 'Organic', wa: 'WhatsApp & CRM', cities: 'Cities (daily sheet view)', daily: 'Daily sheet',
    cohorts: 'Weekly cohorts and breakdowns',
    spend: 'Spend', crmLeads: 'CRM leads', nativeLeads: 'Native leads', crmCpl: 'CRM CPL', nativeCpl: 'Native CPL', gap: 'Native vs CRM',
    visits: 'Website visits', paidVisits: 'Paid website visits', orgVisits: 'Organic website visits', cvr: 'CVR', clicks: 'Clicks', clickToVisit: 'Clicks to visits',
    leads: 'Leads', cpl: 'CPL', share: 'Share', platform: 'Platform', source: 'Source', city: 'City', date: 'Date', total: 'Total', week: 'Week',
    vsPrev: 'vs previous period', national: 'All cities / national', untagged: 'Other paid (no platform)', brandCol: 'Branding (not in spend)', cvrCol: 'CVR (CRM leads ÷ GA4 sessions)', sessions: 'sessions', cpmCol: 'CPM', lctr: 'LCTR (link clicks ÷ impressions)',
    chkTitle: 'Data checks', chkSpend: 'Spend = ad accounts', chkSplit: 'Lead-gen + branding = account total', chkCrm: 'CRM leads = Odoo', chkSheet: 'Daily sheet paid', chkVs: 'vs accounts',
    chkMore: 'Day-by-day check', chkDay: 'Day', chkAcc: 'Account lead-gen', chkDash: 'Dashboard spend', chkTot: 'Account total', chkCrmCol: 'CRM: dashboard / Odoo',
    snapchat: 'Snapchat', google: 'Google Ads', meta: 'Meta', tiktok: 'TikTok', x: 'X Ads', openai: 'OpenAI Ads',
    o_web: 'Website organic', o_meta: 'Organic Meta', o_tiktok: 'Organic TikTok', o_snap: 'Organic Snapchat', o_other: 'Partners, PR and other',
    waSrc: 'WhatsApp & CRM',
    allPlat: 'All platforms', allCities: 'All cities', vCityMix: 'Leads by city', vCityTrend: 'Daily leads by city', paceTitle: 'Leads vs target pace per city', paceSub: 'Running total of leads (Daily sheet) vs where the forecast daily target says each city should be by that day. Above the dashed line = ahead. Green on target, amber within 10%, red more than 10% behind.', paceTgt: 'Target to date', paceAct: 'Leads to date',
    vLeads: 'Leads by platform', vCpl: 'CPL by platform', vGap: 'CRM vs native leads', vVisits: 'Visits and CVR', vSpend: 'Spend and CPL',
    mCpl: 'CPL', mLeads: 'Leads', mSpend: 'Spend',
    cohortTitle: 'Week by week per source', weekdayTitle: 'Day of week (average per day)', cityPlatTitle: 'Paid CRM CPL by city and platform',
    cohortNote: 'Weeks start on Sunday. Darker green = better than that source\'s average, darker red = worse.',
    notes: 'How these numbers work',
    n1: 'Lead totals per group (Paid, Organic, WhatsApp) match the Daily sheet, same as Performance. The split by platform and source comes from Odoo: each day, Odoo leads are scaled to the sheet total for that group. Native leads are what each ad platform reports (Meta = WhatsApp conversations started).',
    noAds: 'Ad platform data is not available right now, so paid spend per platform is split by CRM leads. Totals are exact; per-platform CPLs are estimates until ad data returns (see notes at the bottom).',
    n2: 'Spend, native leads and clicks come from each ad account (Meta, Google, Snapchat, TikTok, X, OpenAI), split into lead-gen and branding by campaign objective; branding is kept out of spend and CPL and shown in its own column. CRM leads are Odoo\'s own counts by source. City comes from the campaign name; campaigns with no city in the name sit under national.',
    n3: 'Website visits are GA4 sessions. GA4 has no city data for this site, so paid visits get their city from the campaign name and organic visits have no city. X and OpenAI ad links have no UTM tags, so their visits are the untagged sessions that start on their own landing pages (landingx, landingchatgpt) on days their ads ran; those are taken out of website organic.',
    n4: 'Organic CPL: Meta, TikTok and Snapchat use the branding spend on that platform; website organic uses the organic budget from the Daily tab; partners and PR have no direct spend.',
    n5: 'City tables use the Daily tab, so they match the sheet the team fills in every day.',
    n6: 'Changes (▲▼) and insights compare the selected period with the period chosen in "Compare to" (the same number of days just before it, the same days last month, or custom dates; with custom dates of a different length, totals are compared as they are), and ignore sources with too little volume to judge.',
    n8: 'Spend and lead targets come from the Forecast tab: each city\'s monthly target for the group spread evenly over the days of the month. Spend and CPL targets include each group\'s share of the marketing overhead (split by budget), the same as Performance; actual spend is direct media spend from the Daily tab.',
    n7: 'WhatsApp campaign numbers (sent, delivered, seen, leads, spend) come from the Awon WA Performance Report sheet. Rates: delivered / sent, seen / delivered, leads / delivered.',
    inOdoo: 'In Odoo now:',
    tgtTD: 'Target to date', tgtMonth: 'Month target', vsR: r => `vs ${r}`, tgtCpl: 'Target', tgtLine: 'Daily target', achieved: 'achieved', dayTotal: 'Total',
    srcOdoo: 'CRM leads from Odoo did not load', srcAds: 'Ad platform and GA4 data did not load', srcRetry: 'The server retries every minute; click Refresh in a minute or two.',
    waRep: 'WhatsApp campaigns', waRepSub: 'From the WA Performance Report sheet', waRepNone: 'No rows filled in the WA Performance Report for this period yet.',
    sent: 'Sent', delivered: 'Delivered', seen: 'Seen', repLeads: 'Leads (report)', repSpend: 'Spend (report)', repCpl: 'CPL (report)',
    delivRate: 'Delivery rate', seenRate: 'Seen rate', leadRate: 'Lead rate', cpm: 'Cost per 1K delivered', ofSent: 'of sent', ofDeliv: 'of delivered',
    up: 'up', down: 'down',
    // insight templates
    iCplGood: (s, p, a, b) => `${s}: CRM CPL ${p} lower (${a} vs ${b})`,
    iCplBad: (s, p, a, b) => `${s}: CRM CPL ${p} higher (${a} vs ${b})`,
    iLeadsUp: (s, p, n) => `${s}: leads ${p} higher (${n})`,
    iLeadsDown: (s, p, n) => `${s}: leads ${p} lower (${n})`,
    iGap: (s, p) => `${s}: the platform reports ${p} more leads than reached the CRM`,
    iCvrDown: (s, a, b) => `${s}: website CVR fell to ${a} (from ${b})`,
    iCvrUp: (s, a, b) => `${s}: website CVR rose to ${a} (from ${b})`,
    iLoss: (s, p) => `${s}: only ${p} of ad clicks arrive as website visits`,
    iShift: (a, b, x, y) => `${a} brings CRM leads at ${x}, ${b} at ${y}`,
    aScale: (s) => `Scale ${s} gradually (+15 to 20% budget every 2 to 3 days) while CPL holds; duplicate the best ad sets and keep the same audiences and creatives.`,
    aScaleCity: (s, c) => `Move budget into ${s} in ${c}: raise that city's daily budget step by step and watch CPL daily.`,
    aFix: (s) => `Check ${s} for creative fatigue (frequency, CTR drop), refresh 2 to 3 creatives, tighten audiences and pause the weakest ad sets; cut budget if CPL does not recover in 3 days.`,
    aFixCity: (s, c) => `Review ${s} in ${c}: compare creatives and targeting with the best city, cut the weakest ad sets and reallocate.`,
    aLeadsDown: (s) => `Check ${s} delivery (budget caps, rejected ads, learning phase) and landing page; compare with the previous period's top creatives.`,
    aLeadsUp: (s) => `Find what changed on ${s} (new creative, post, offer, partner) and repeat it; make sure pickups can absorb the extra leads.`,
    aGap: (s) => `Audit tracking on ${s}: test the form and the Odoo source tagging end to end, and check for duplicate or spam leads.`,
    aCvrDown: (s) => `Check the ${s} landing page: load speed, form errors, broken WhatsApp link; compare by device.`,
    aCvrUp: (s) => `Keep the current ${s} landing setup and push more traffic to it.`,
    aLoss: (s) => `Most ${s} clicks are lost before the page loads: speed up the landing page, check UTM tags and accidental clicks.`,
    aShift: (a, b) => `Shift 10 to 20% of ${b} budget to ${a} and review after 3 days.`,
  },
  ar: {
    stLegend: 'التمييز اللوني مقابل المستهدف: أخضر على المستهدف، أصفر ضمن 10%، أحمر أبعد من 10%. تكلفة العميل تُقارن بمستهدف الشهر (الميزانية ÷ العملاء المستهدفين).',
    winTitle: 'الإعلانات الفائزة', winSub: 'أقل تكلفة لكل عميل محتمل من المنصة بين إعلانات توليد العملاء في الفترة المحددة', winLoading: 'جارٍ تحميل معاينات الإعلانات…', winNone: 'لا يوجد إعلان مؤهل في هذه الفترة بعد.', winErr: 'تعذّر تحميل معاينات الإعلانات', winMeta: 'ميتا', winTiktok: 'تيك توك', winSnapchat: 'سناب شات', winCpl: 'تكلفة العميل', winSpend: 'الإنفاق', winLeads: 'العملاء', winAvg: 'متوسط المنصة', winMin: m => `إعلانات أنفقت ${m} على الأقل`, winMerged: n => `${n} إعلانات بنفس التصميم`, winNoThumb: 'لا توجد معاينة', winNote: 'المعاينات تأتي مباشرة من منصات الإعلان وتتحدّث كل 30 دقيقة. التصميم نفسه عند تشغيله في عدة مجموعات أو مدن يُجمع معًا. عملاء ميتا يشملون عملاء الموقع ومحادثات واتساب.',
    insights: 'ما الذي تغيّر وماذا نفعل', insightsSub: (a, b) => `الفترة المحددة مقارنة بـ ${b}`,
    noInsights: 'لا تغيرات كبيرة مقارنة بالفترة السابقة. حافظوا على الميزانيات واستمروا في اختبار الإعلانات.',
    referral: 'الإحالة', refLeads: 'عملاء الإحالة', refShare: 'من إجمالي العملاء', refPickups: 'الاستلامات', refRate: 'نسبة الاستلام', refKg: 'الكيلوغرامات المجمّعة',
    refNote: 'الإحالة = عملاء Odoo من المصادر Referral وReferral-new وfamily_friends (أعداد Odoo دون مطابقة الشيت اليومي). الاستلامات والكيلوغرامات للعملاء المنشأين في الفترة الذين وصلوا إلى Won. تبقى أيضاً ضمن العضوي أعلاه. لا توجد بيانات زيارات للموقع للإحالة بعد.',
    refNone: 'لا يوجد عملاء إحالة في هذه الفترة.', refDaily: 'عملاء الإحالة يومياً', pickupRate: 'نسبة الاستلام', kg: 'كغ', pickups: 'الاستلامات',
    paid: 'الإعلانات المدفوعة', organic: 'العضوي', wa: 'واتساب وإعادة التفعيل', cities: 'المدن (عرض الشيت اليومي)', daily: 'الشيت اليومي',
    cohorts: 'المجموعات الأسبوعية والتقسيمات',
    spend: 'الإنفاق', crmLeads: 'عملاء CRM', nativeLeads: 'عملاء المنصة', crmCpl: 'تكلفة عميل CRM', nativeCpl: 'تكلفة عميل المنصة', gap: 'المنصة مقابل CRM',
    visits: 'زيارات الموقع', paidVisits: 'زيارات الموقع المدفوعة', orgVisits: 'زيارات الموقع العضوية', cvr: 'نسبة التحويل', clicks: 'النقرات', clickToVisit: 'النقرات إلى زيارات',
    leads: 'العملاء', cpl: 'تكلفة العميل', share: 'الحصة', platform: 'المنصة', source: 'المصدر', city: 'المدينة', date: 'التاريخ', total: 'الإجمالي', week: 'الأسبوع',
    vsPrev: 'مقارنة بالفترة السابقة', national: 'كل المدن / وطني', untagged: 'مدفوع آخر (بدون منصة)', brandCol: 'التوعية (خارج الصرف)', cvrCol: 'نسبة التحويل (ليدز CRM ÷ جلسات GA4)', sessions: 'جلسة', cpmCol: 'تكلفة الألف ظهور (CPM)', lctr: 'نسبة النقر على الرابط (النقرات ÷ الظهور)',
    chkTitle: 'فحص البيانات', chkSpend: 'الصرف = الحسابات الإعلانية', chkSplit: 'توليد الليدز + التوعية = إجمالي الحساب', chkCrm: 'ليدز CRM = أودو', chkSheet: 'المدفوع في الشيت اليومي', chkVs: 'مقابل الحسابات',
    chkMore: 'الفحص يوماً بيوم', chkDay: 'اليوم', chkAcc: 'توليد الليدز في الحساب', chkDash: 'صرف اللوحة', chkTot: 'إجمالي الحساب', chkCrmCol: 'CRM: اللوحة / أودو',
    snapchat: 'سناب شات', google: 'إعلانات جوجل', meta: 'ميتا', tiktok: 'تيك توك', x: 'إعلانات إكس', openai: 'إعلانات OpenAI',
    o_web: 'الموقع (عضوي)', o_meta: 'ميتا العضوي', o_tiktok: 'تيك توك العضوي', o_snap: 'سناب العضوي', o_other: 'الشركاء والعلاقات العامة وغيرها',
    waSrc: 'واتساب وإعادة التفعيل',
    allPlat: 'كل المنصات', allCities: 'كل المدن', vCityMix: 'العملاء حسب المدينة', vCityTrend: 'العملاء يومياً حسب المدينة', paceTitle: 'وتيرة العملاء مقابل الهدف لكل مدينة', paceSub: 'المجموع التراكمي للعملاء (الشيت اليومي) مقابل ما يجب أن تصله كل مدينة حتى ذلك اليوم حسب الهدف اليومي في التوقعات. فوق الخط المتقطع = متقدمة. أخضر على الهدف، أصفر ضمن 10%، أحمر متأخرة أكثر من 10%.', paceTgt: 'الهدف حتى اليوم', paceAct: 'العملاء حتى اليوم',
    vLeads: 'العملاء حسب المنصة', vCpl: 'تكلفة العميل حسب المنصة', vGap: 'CRM مقابل المنصة', vVisits: 'الزيارات والتحويل', vSpend: 'الإنفاق وتكلفة العميل',
    mCpl: 'تكلفة العميل', mLeads: 'العملاء', mSpend: 'الإنفاق',
    cohortTitle: 'أسبوعاً بأسبوع لكل مصدر', weekdayTitle: 'حسب يوم الأسبوع (متوسط يومي)', cityPlatTitle: 'تكلفة عميل CRM المدفوع حسب المدينة والمنصة',
    cohortNote: 'الأسابيع تبدأ يوم الأحد. الأخضر الأغمق أفضل من متوسط المصدر، والأحمر الأغمق أسوأ.',
    notes: 'كيف تُحسب الأرقام',
    n1: 'إجمالي العملاء لكل مجموعة (مدفوع، عضوي، واتساب) مطابق للشيت اليومي كما في قسم الأداء. التوزيع حسب المنصة والمصدر من Odoo: كل يوم تُعدل أرقام Odoo لتساوي إجمالي الشيت لتلك المجموعة. عملاء المنصة كما تعلنها كل منصة إعلانية (ميتا = محادثات واتساب).',
    noAds: 'بيانات المنصات الإعلانية غير متاحة حالياً، لذلك وُزع الإنفاق المدفوع على المنصات حسب عملاء CRM. الإجماليات دقيقة، وتكلفة العميل لكل منصة تقديرية حتى تعود بيانات الإعلانات (راجع الملاحظات أسفل الصفحة).',
    n2: 'الإنفاق والليدز من المنصة والنقرات تأتي من كل حساب إعلاني (ميتا، قوقل، سناب شات، تيك توك، إكس، OpenAI)، مقسمة إلى توليد ليدز وتوعية حسب هدف الحملة؛ التوعية خارج الإنفاق وتكلفة الليد وتظهر في عمود خاص. ليدز CRM هي أعداد أودو حسب المصدر. المدينة من اسم الحملة؛ الحملات بلا مدينة تظهر تحت وطني.',
    n3: 'زيارات الموقع هي جلسات GA4. لا توجد بيانات مدن في GA4 لهذا الموقع، لذلك المدينة للزيارات المدفوعة من اسم الحملة والزيارات العضوية بلا مدينة. روابط إعلانات إكس وOpenAI بدون UTM، لذلك زياراتها هي الجلسات غير الموسومة التي تبدأ من صفحات الهبوط الخاصة بها (landingx وlandingchatgpt) في أيام تشغيل إعلاناتها، وتُخصم من زيارات الموقع العضوية.',
    n4: 'تكلفة العميل العضوي: ميتا وتيك توك وسناب تستخدم إنفاق العلامة على المنصة نفسها؛ الموقع يستخدم ميزانية العضوي من التبويب اليومي؛ الشركاء والعلاقات العامة بلا إنفاق مباشر.',
    n5: 'جداول المدن من التبويب اليومي لتطابق الشيت الذي يملؤه الفريق يومياً.',
    n6: 'التغيّرات (▲▼) والملاحظات تقارن الفترة المحددة بالفترة المختارة في "قارن مع" (نفس عدد الأيام قبلها مباشرة، أو نفس الأيام من الشهر السابق، أو تواريخ مخصصة؛ إذا اختلف عدد الأيام تُقارن الإجماليات كما هي)، وتتجاهل المصادر ذات الحجم القليل.',
    n8: 'مستهدفات الإنفاق والعملاء من تبويب التوقعات: المستهدف الشهري لكل مدينة موزع بالتساوي على أيام الشهر. مستهدفات الإنفاق وتكلفة العميل تشمل حصة كل مجموعة من المصاريف التسويقية العامة (حسب الميزانية) كما في قسم الأداء؛ الإنفاق الفعلي هو الإنفاق الإعلاني المباشر من التبويب اليومي.',
    n7: 'أرقام حملات واتساب (المرسلة، المستلمة، المقروءة، العملاء، الإنفاق) من شيت تقرير أداء واتساب. النسب: المستلمة / المرسلة، المقروءة / المستلمة، العملاء / المستلمة.',
    inOdoo: 'في Odoo الآن:',
    tgtTD: 'المستهدف حتى تاريخه', tgtMonth: 'مستهدف الشهر', vsR: r => `مقارنة بـ ${r}`, tgtCpl: 'المستهدف', tgtLine: 'المستهدف اليومي', achieved: 'محقق', dayTotal: 'الإجمالي',
    srcOdoo: 'لم يتم تحميل عملاء CRM من Odoo', srcAds: 'لم يتم تحميل بيانات المنصات الإعلانية وGA4', srcRetry: 'يعيد الخادم المحاولة كل دقيقة؛ اضغط تحديث بعد دقيقة أو دقيقتين.',
    waRep: 'حملات واتساب', waRepSub: 'من شيت تقرير أداء واتساب', waRepNone: 'لا توجد بيانات مدخلة في تقرير أداء واتساب لهذه الفترة بعد.',
    sent: 'المرسلة', delivered: 'المستلمة', seen: 'المقروءة', repLeads: 'العملاء (التقرير)', repSpend: 'الإنفاق (التقرير)', repCpl: 'تكلفة العميل (التقرير)',
    delivRate: 'نسبة الاستلام', seenRate: 'نسبة القراءة', leadRate: 'نسبة التحويل', cpm: 'التكلفة لكل 1000 مستلمة', ofSent: 'من المرسلة', ofDeliv: 'من المستلمة',
    up: 'ارتفاع', down: 'انخفاض',
    iCplGood: (s, p, a, b) => `${s}: تكلفة عميل CRM أقل بـ ${p} (${a} مقابل ${b})`,
    iCplBad: (s, p, a, b) => `${s}: تكلفة عميل CRM أعلى بـ ${p} (${a} مقابل ${b})`,
    iLeadsUp: (s, p, n) => `${s}: العملاء أعلى بـ ${p} (${n})`,
    iLeadsDown: (s, p, n) => `${s}: العملاء أقل بـ ${p} (${n})`,
    iGap: (s, p) => `${s}: المنصة تعلن عملاء أكثر بـ ${p} مما وصل إلى CRM`,
    iCvrDown: (s, a, b) => `${s}: نسبة تحويل الموقع انخفضت إلى ${a} (من ${b})`,
    iCvrUp: (s, a, b) => `${s}: نسبة تحويل الموقع ارتفعت إلى ${a} (من ${b})`,
    iLoss: (s, p) => `${s}: ${p} فقط من نقرات الإعلانات تصل كزيارات للموقع`,
    iShift: (a, b, x, y) => `${a} يجلب عميل CRM بـ ${x} و${b} بـ ${y}`,
    aScale: (s) => `زيدوا ميزانية ${s} تدريجياً (+١٥ إلى ٢٠٪ كل ٢ إلى ٣ أيام) ما دامت التكلفة ثابتة، وكرروا أفضل المجموعات الإعلانية بنفس الجمهور والإعلانات.`,
    aScaleCity: (s, c) => `انقلوا ميزانية إلى ${s} في ${c}: ارفعوا الميزانية اليومية للمدينة تدريجياً وراقبوا التكلفة يومياً.`,
    aFix: (s) => `افحصوا ${s} من ناحية تشبع الإعلانات (التكرار وانخفاض نسبة النقر)، جددوا ٢ إلى ٣ إعلانات، ضيّقوا الجمهور وأوقفوا أضعف المجموعات؛ خفّضوا الميزانية إن لم تتحسن خلال ٣ أيام.`,
    aFixCity: (s, c) => `راجعوا ${s} في ${c}: قارنوا الإعلانات والاستهداف بأفضل مدينة، أوقفوا الأضعف وأعيدوا التوزيع.`,
    aLeadsDown: (s) => `افحصوا وصول ${s} (حدود الميزانية، الإعلانات المرفوضة، مرحلة التعلم) وصفحة الهبوط، وقارنوا بأفضل إعلانات الفترة السابقة.`,
    aLeadsUp: (s) => `اعرفوا ما الذي تغيّر في ${s} (إعلان جديد، منشور، عرض، شريك) وكرروه، وتأكدوا أن الاستلام يستوعب العملاء الإضافيين.`,
    aGap: (s) => `دققوا التتبع في ${s}: اختبروا النموذج وتصنيف المصدر في Odoo من البداية للنهاية، وتحققوا من العملاء المكررين أو الوهميين.`,
    aCvrDown: (s) => `افحصوا صفحة هبوط ${s}: سرعة التحميل، أخطاء النموذج، رابط واتساب؛ وقارنوا حسب الجهاز.`,
    aCvrUp: (s) => `حافظوا على إعداد صفحة هبوط ${s} الحالي ووجهوا لها زيارات أكثر.`,
    aLoss: (s) => `معظم نقرات ${s} تضيع قبل تحميل الصفحة: سرّعوا صفحة الهبوط وتحققوا من وسوم UTM والنقرات العرضية.`,
    aShift: (a, b) => `انقلوا ١٠ إلى ٢٠٪ من ميزانية ${b} إلى ${a} وراجعوا بعد ٣ أيام.`,
  },
};
const CITY = {
  riyadh: ['Riyadh', 'الرياض'], jeddah: ['Jeddah', 'جدة'], mecca: ['Makkah', 'مكة'], taif: ['Taif', 'الطائف'], madina: ['Madinah', 'المدينة'],
  sharqia: ['Eastern Province', 'الشرقية'], asir: ['Asir', 'عسير'], hail: ['Hail', 'حائل'], qassim: ['Qassim', 'القصيم'], kharj: ['Al Kharj', 'الخرج'], yanbu: ['Yanbu', 'ينبع'],
};
const PAID = ['snapchat', 'google', 'meta', 'tiktok', 'x', 'openai'];
// X and OpenAI run on and off: they always have a row in the paid table, but charts, chips and heat maps show them only when they have data
const PART_TIME = ['x', 'openai'];
const live = A => PAID.filter(p => !PART_TIME.includes(p) || (A.paid[p] && (A.paid[p].spend || A.paid[p].crm || A.paid[p].brand)));
const ORG = ['o_web', 'o_meta', 'o_tiktok', 'o_snap', 'o_other'];
const COL = { snapchat: '#eda737', google: '#0ca39d', meta: '#1d4a4f', tiktok: '#b54e37', x: '#5b6770', openai: '#7a5c99', untagged: '#9bb7b9',
  o_web: '#0ca39d', o_meta: '#1d4a4f', o_tiktok: '#b54e37', o_snap: '#eda737', o_other: '#9bb7b9', wa: '#24595f' };
const ORG_GA = { o_web: 'web', o_meta: 'meta', o_tiktok: 'tiktok', o_snap: 'snapchat' };       // organic platform -> GA4 platform
const ORG_BRAND = { o_meta: 'meta', o_tiktok: 'tiktok', o_snap: 'snapchat' };                    // organic platform -> branding spend platform

let L = 'en', t = k => T[L][k];
const ui = { paidView: 'leads', orgView: 'leads', cityPlat: 'all', dayCity: 'all', cohortMetric: 'cpl', cityView: 'mix' };
try { Object.assign(ui, JSON.parse(localStorage.getItem('awon-mkt-ui') || '{}')); } catch (e) {}
const saveUi = () => { try { localStorage.setItem('awon-mkt-ui', JSON.stringify(ui)); } catch (e) {} };

// ---------------- format ----------------
const loc = () => (L === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US');
const fN = (v, d = 0) => v == null || !isFinite(v) ? '-' : new Intl.NumberFormat(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const fU = v => v == null || !isFinite(v) ? '-' : '$' + fN(v, Math.abs(v) < 10 ? 2 : 0);
const fU2 = v => v == null || !isFinite(v) ? '-' : '$' + fN(v, 2);
const fC = v => v == null || !isFinite(v) ? '-' : '$' + fN(v, 2);
const fP = (v, d = 1) => v == null || !isFinite(v) ? '-' : fN(v * 100, d) + '%';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = s => `<span class="num">${s}</span>`;
const div = (a, b) => (b ? a / b : null);
const cplOf = (s, l) => (s > 0 && l ? s / l : null);       // no CPL when nothing was spent
const addD = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const cityName = k => (CITY[k] ? CITY[k][L === 'ar' ? 1 : 0] : k ? k : t('national'));
const pName = p => (p === 'wa' ? t('waSrc') : p === 'untagged' ? t('untagged') : t(p));
// change badge; good = direction that is good for this metric ('up' or 'down')
let CMP_ON = true;
function delta(cur, prev, good = 'up', minBase = 0) {
  if (!CMP_ON) return '';
  if (cur == null || prev == null || !isFinite(cur) || !isFinite(prev) || !prev || Math.abs(prev) < minBase) return '';
  const r = cur / prev - 1; if (Math.abs(r) < 0.005) return `<span class="dl flat">${num('0%')}</span>`;
  const isGood = (r > 0) === (good === 'up');
  return `<span class="dl ${good === 'neutral' ? 'flat' : isGood ? 'good' : 'bad'}">${num((r > 0 ? '▲ ' : '▼ ') + fN(Math.abs(r) * 100, 0) + '%')}</span>`;
}

// ---------------- aggregation ----------------
function blankP() { return { spend: 0, native: 0, crm: 0, clicks: 0, visits: 0, won: 0, kg: 0, brand: 0, impr: 0 }; }
function aggregate(ds, from, to) {
  const A = { paid: {}, paidCity: {}, org: {}, wa: { spend: 0, crm: 0 }, waCity: {}, waR: { spend: 0, sent: 0, delivered: 0, seen: 0, leads: 0, n: 0 }, waRCity: {}, sheetCity: {}, orgSheetSpend: 0, orgVisitsAll: 0, days: {} };
  for (const p of [...PAID, 'untagged']) A.paid[p] = blankP();
  for (const p of ORG) A.org[p] = { leads: 0, visits: 0, spend: 0 };
  const day = d => A.days[d] || (A.days[d] = { paid: {}, org: {}, waSpend: 0, waCrm: 0, paidSpend: 0, paidCrm: 0, paidNative: 0, paidVisits: 0, orgLeads: 0, orgVisits: 0, orgSpend: 0, sheet: {} });
  const pc = (p, c) => { const k = p + '|' + c; return A.paidCity[k] || (A.paidCity[k] = { p, c, ...blankP() }); };
  // ad platforms: native leads, clicks and spend shares only (spend itself comes from the Daily sheet, as on Performance)
  const adLg = {}, adBr = {}, perLg = { tot: 0, p: {} }, perBr = { tot: 0, p: {} };
  // acct[p][d] = that ad account's own numbers that day (the platform is the account the row came from)
  const acct = {}; for (const p of PAID) acct[p] = {};
  const acc = (p, d) => acct[p][d] || (acct[p][d] = { lg: 0, br: 0, native: 0, clicks: 0, city: {} });
  const addSh = (o, p, v) => { o.tot += v; o.p[p] = (o.p[p] || 0) + v; };
  for (const p of PAID) for (const [d, c, lg, sp, nl, ck, im = 0] of ((ds.ads && ds.ads.camps && ds.ads.camps[p]) || [])) {
    if (d < from || d > to) continue;
    const a = acc(p, d);
    if (!lg) { a.br += sp; addSh(adBr[d] || (adBr[d] = { tot: 0, p: {} }), p, sp); addSh(perBr, p, sp); continue; }
    a.lg += sp; a.native += nl; a.clicks += ck; a.city[c || ''] = (a.city[c || ''] || 0) + sp;
    const L = adLg[d] || (adLg[d] = { tot: 0, p: {}, city: {} });
    addSh(L, p, sp); addSh(perLg, p, sp);
    if (c) addSh(L.city[c] || (L.city[c] = { tot: 0, p: {} }), p, sp);
    const x = A.paid[p]; x.native += nl; x.clicks += ck; x.impr += im;
    const y = pc(p, c); y.native += nl; y.clicks += ck; y.impr += im;
    const D = day(d); D.paidNative += nl; (D.paid[p] = D.paid[p] || blankP()).native += nl;
  }
  // fall back to the platform-level daily rows when campaign detail is missing
  if (!perLg.tot && !perBr.tot) for (const p of PAID) for (const [d, lg, br] of ((ds.ads && ds.ads.platforms && ds.ads.platforms[p]) || [])) {
    if (d < from || d > to) continue;
    if (lg) { addSh(adLg[d] || (adLg[d] = { tot: 0, p: {}, city: {} }), p, lg); addSh(perLg, p, lg); }
    if (br) { addSh(adBr[d] || (adBr[d] = { tot: 0, p: {} }), p, br); addSh(perBr, p, br); }
  }
  // GA4 sessions
  for (const [d, kind, plat, c, s] of ((ds.ads && ds.ads.ga) || [])) {
    if (d < from || d > to) continue;
    const D = day(d);
    if (kind === 'paid') {
      const p = PAID.includes(plat) ? plat : 'untagged';
      A.paid[p].visits += s; pc(p, c).visits += s; D.paidVisits += s; (D.paid[p] = D.paid[p] || blankP()).visits += s;
    } else {
      A.orgVisitsAll += s; D.orgVisits += s;
      const op = Object.keys(ORG_GA).find(k => ORG_GA[k] === plat) || 'o_web';
      A.org[op].visits += s; (D.org[op] = D.org[op] || { leads: 0, visits: 0 }).visits += s;
    }
  }
  // X and OpenAI ads: untagged landing-page sessions (GA4 files them under website organic), only on days that account's ads ran
  for (const [d, p, s] of ((ds.ads && ds.ads.lp) || [])) {
    if (d < from || d > to || !(acct[p] && acct[p][d] && acct[p][d].clicks > 0)) continue;
    const D = day(d);
    A.paid[p].visits += s; pc(p, '').visits += s; D.paidVisits += s; (D.paid[p] = D.paid[p] || blankP()).visits += s;
    A.orgVisitsAll -= s; D.orgVisits -= s; A.org.o_web.visits -= s; (D.org.o_web = D.org.o_web || { leads: 0, visits: 0 }).visits -= s;
  }
  // Odoo CRM leads. Group totals follow the Daily sheet (as on Performance): each day, a group's Odoo leads are scaled
  // to the sheet's number for that group, so platforms and sources keep Odoo's mix but add up to the sheet.
  const sheetG = {}, odooG = {};
  const gAdd = (o, d, g, v) => { const x = o[d] || (o[d] = { paid: 0, organic: 0, wa: 0 }); x[g] += v; };
  for (const m of Object.values(ds.months || {})) for (const r of (m.rows || [])) if (r[0] >= from && r[0] <= to) { gAdd(sheetG, r[0], 'paid', r[2]); gAdd(sheetG, r[0], 'organic', r[4]); gAdd(sheetG, r[0], 'wa', r[6]); }
  for (const r of ((ds.odoo && ds.odoo.rows) || [])) if (r[0] >= from && r[0] <= to && sheetG[r[0]] && r[2] in sheetG[r[0]]) gAdd(odooG, r[0], r[2], r[5]);
  const fac = (d, g) => (sheetG[d] && odooG[d] && odooG[d][g] ? sheetG[d][g] / odooG[d][g] : 1);
  A.odooRaw = { paid: 0, organic: 0, wa: 0 }; A.odooPaid = {};
  const crmDay = {}, crmPer = { tot: 0, p: {} };
  for (const [d, c, g, plat, won, n0, kg] of ((ds.odoo && ds.odoo.rows) || [])) {
    if (d < from || d > to) continue;
    if (g in A.odooRaw) A.odooRaw[g] += n0;
    const n = g === 'paid' ? n0 : n0 * fac(d, g);   // paid = Odoo's own counts (checked against the ad platforms); others follow the sheet
    if (g === 'paid') { const k = PAID.includes(plat) ? plat : 'untagged'; const o = A.odooPaid[d] || (A.odooPaid[d] = {}); o[k] = (o[k] || 0) + n0; }
    const D = day(d);
    if (g === 'paid') {
      const p = PAID.includes(plat) ? plat : 'untagged';
      const x = A.paid[p]; x.crm += n; if (won) { x.won += n; x.kg += kg; }
      if (p !== 'untagged') { addSh(crmDay[d] || (crmDay[d] = { tot: 0, p: {} }), p, n); addSh(crmPer, p, n); }
      const y = pc(p, c === 'unknown' ? '' : c); y.crm += n;
      D.paidCrm += n; (D.paid[p] = D.paid[p] || blankP()).crm += n;
    } else if (g === 'organic') {
      const op = ORG.includes(plat) ? plat : 'o_other';
      A.org[op].leads += n; D.orgLeads += n; (D.org[op] = D.org[op] || { leads: 0, visits: 0 }).leads += n;
    } else if (g === 'wa') {
      A.wa.crm += n; D.waCrm += n; const w = A.waCity[c] || (A.waCity[c] = { crm: 0 }); w.crm += n;
    }
  }
  // Sheet leads on days Odoo has none for that group
  for (const [d, x] of Object.entries(sheetG)) {
    const o = odooG[d] || {}, D = day(d);
    if (x.paid && !o.paid && !A.useAcct) { A.paid.untagged.crm += x.paid; pc('untagged', '').crm += x.paid; D.paidCrm += x.paid; (D.paid.untagged = D.paid.untagged || blankP()).crm += x.paid; }
    if (x.organic && !o.organic) { A.org.o_other.leads += x.organic; D.orgLeads += x.organic; (D.org.o_other = D.org.o_other || { leads: 0, visits: 0 }).leads += x.organic; }
    if (x.wa && !o.wa) { A.wa.crm += x.wa; D.waCrm += x.wa; }
  }
  // Daily tab (sheet): spend for every group, as on Performance. The sheet already keeps branding out of Paid spend (column F is
  // lead-gen only; branding is in the Organic spend, column L), so nothing is moved here; branding is only split by platform.
  const brShare = d => { const x = adLg[d], y = adBr[d], l = x ? x.tot : 0, b = y ? y.tot : 0; return l + b > 0 ? b / (l + b) : (perLg.tot + perBr.tot > 0 ? perBr.tot / (perLg.tot + perBr.tot) : 0); };
  const pick = (...o) => o.find(x => x && x.tot > 0);
  A.alloc = perLg.tot > 0 ? 'ads' : 'crm';
  A.useAcct = perLg.tot + perBr.tot > 0;
  A.acct = acct;
  if (A.useAcct) for (const p of PAID) for (const [d, a] of Object.entries(acct[p])) {
    const D = day(d), x = A.paid[p], dp = D.paid[p] = D.paid[p] || blankP();
    x.spend += a.lg; x.brand += a.br; D.paidSpend += a.lg; dp.spend += a.lg; dp.brand = (dp.brand || 0) + a.br;
    for (const [c, v] of Object.entries(a.city)) pc(p, c).spend += v;
  }
  let orgBrandWeb = 0;
  for (const m of Object.values(ds.months || {})) for (const r of (m.rows || [])) {
    const [d, c, pl, ps0, ol, os0, wl, ws] = r;
    if (d < from || d > to) continue;
    const ps = ps0, os = os0;
    const D = day(d);
    // paid spend per platform: the city's own ad mix that day, else the day's national mix, else the period mix, else CRM lead mix
    if (ps > 0 && !A.useAcct) {
      const L = adLg[d], sh = pick(L && L.city[c], L, perLg, crmDay[d], crmPer);
      const parts = sh ? Object.entries(sh.p).map(([p, v]) => [p, v / sh.tot]) : [['untagged', 1]];
      for (const [p, f] of parts) {
        const v = ps * f;
        A.paid[p].spend += v; pc(p, c).spend += v; D.paidSpend += v; (D.paid[p] = D.paid[p] || blankP()).spend += v;
      }
    }
    // organic (branding) spend per platform, from the sheet's Organic spend and that day's branding mix on the platforms
    if (os0 > 0 && A.useAcct) orgBrandWeb += os0;   // branding per platform comes from the accounts (below); the website keeps the rest
    else if (os0 > 0) {
      const sh = pick(adBr[d], perBr);
      if (sh) for (const [p, v] of Object.entries(sh.p)) { A.paid[p].brand += os0 * v / sh.tot; if (!Object.values(ORG_BRAND).includes(p)) orgBrandWeb += os0 * v / sh.tot; }
      else orgBrandWeb += os0;
    }
    const s = A.sheetCity[c] || (A.sheetCity[c] = { pl: 0, ps: 0, ol: 0, os: 0, wl: 0, ws: 0 });
    s.pl += pl; s.ps += ps; s.ol += ol; s.os += os; s.wl += wl; s.ws += ws;
    A.orgSheetSpend += os0; A.wa.spend += ws;
    D.waSpend += ws; D.orgSpend += os;
    const sc = D.sheet[c] || (D.sheet[c] = { pl: 0, ps: 0, ol: 0, os: 0, wl: 0, ws: 0 });
    sc.pl += pl; sc.ps += ps; sc.ol += ol; sc.os += os; sc.wl += wl; sc.ws += ws;
    const w = A.waCity[c] || (A.waCity[c] = { crm: 0 }); w.spend = (w.spend || 0) + ws;
  }
  // WhatsApp campaign report: [date, city, spend, sent, delivered, seen, leads]
  const WR = ['spend', 'sent', 'delivered', 'seen', 'leads'];
  for (const r of ((ds.waReport && ds.waReport.rows) || [])) {
    const [d, c] = r;
    if (d < from || d > to) continue;
    const D = day(d), dw = D.waR || (D.waR = { spend: 0, sent: 0, delivered: 0, seen: 0, leads: 0 }), cw = A.waRCity[c] || (A.waRCity[c] = { spend: 0, sent: 0, delivered: 0, seen: 0, leads: 0 });
    WR.forEach((k, i) => { A.waR[k] += r[2 + i]; dw[k] += r[2 + i]; cw[k] += r[2 + i]; });
    A.waR.n++;
  }
  // organic spend per platform: branding of that platform; website gets the sheet's organic spend plus other branding
  for (const [op, bp] of Object.entries(ORG_BRAND)) A.org[op].spend = A.paid[bp].brand;
  A.org.o_web.spend = A.useAcct ? Math.max(0, orgBrandWeb - Object.values(ORG_BRAND).reduce((a, bp) => a + A.paid[bp].brand, 0)) : orgBrandWeb;
  // totals
  const P = blankP();
  for (const p of [...PAID, 'untagged']) for (const k of Object.keys(P)) P[k] += A.paid[p][k];
  A.paidT = P;
  A.orgT = ORG.reduce((o, p) => { o.leads += A.org[p].leads; o.spend += A.org[p].spend; return o; }, { leads: 0, spend: 0 });
  A.orgT.visits = A.orgVisitsAll;
  A.orgT.webLeads = ['o_web', 'o_meta', 'o_tiktok', 'o_snap'].reduce((a, p) => a + A.org[p].leads, 0);
  return A;
}

// ---------------- data checks ----------------
// For every platform and day in the period: table spend = that ad account's lead-gen spend (within $1); lead-gen + branding =
// the account's whole spend; CRM leads = Odoo's count for that platform's source IDs. The Daily sheet's paid spend is shown
// next to the accounts as a reconciliation (it is entered by hand, so it is a note, not a failure).
function dataChecks(ds, C, from, to) {
  if (!C.useAcct) return '';
  const tot = {}; for (const p of PAID) for (const [d, v] of ((ds.ads && ds.ads.tot && ds.ads.tot[p]) || [])) (tot[p] = tot[p] || {})[d] = v;
  const sheet = {}; for (const m of Object.values(ds.months || {})) for (const r of (m.rows || [])) if (r[0] >= from && r[0] <= to) sheet[r[0]] = (sheet[r[0]] || 0) + r[3];
  const days = Object.keys(C.days).filter(d => d >= from && d <= to).sort();
  const rows = [], bad = { spend: 0, split: 0, crm: 0 };
  let accLg = 0, sh = 0;
  for (const d of days) {
    let dayLg = 0;
    for (const p of [...PAID, 'untagged']) {
      const a = p === 'untagged' ? null : (C.acct[p][d] || { lg: 0, br: 0 }), dp = C.days[d].paid[p] || blankP();
      const crmO = (C.odooPaid[d] && C.odooPaid[d][p]) || 0, crmD = dp.crm || 0;
      if (p === 'untagged' && !crmO && !crmD) continue;
      if (PART_TIME.includes(p) && !crmO && !crmD && !a.lg && !a.br) continue;
      const t0 = a && tot[p] ? tot[p][d] : null;
      const fSpend = a && Math.abs((dp.spend || 0) - a.lg) > 1, fSplit = a && t0 != null && Math.abs(a.lg + a.br - t0) > 1, fCrm = Math.round(crmD) !== Math.round(crmO);
      if (fSpend) bad.spend++; if (fSplit) bad.split++; if (fCrm) bad.crm++;
      if (a) dayLg += a.lg;
      rows.push(`<tr class="${fSpend || fSplit || fCrm ? 'chk-bad' : ''}"><td>${esc(fDay(d))}</td><td>${esc(pName(p))}</td>
        <td>${a ? num(fU2(a.lg)) : '-'}</td><td class="${fSpend ? 'chk-x' : ''}">${a ? num(fU2(dp.spend || 0)) : '-'}</td>
        <td>${a ? num(fU2(a.br)) : '-'}</td><td class="${fSplit ? 'chk-x' : ''}">${a && t0 != null ? num(fU2(t0)) : '-'}</td>
        <td class="${fCrm ? 'chk-x' : ''}">${num(fN(crmD))} / ${num(fN(crmO))}</td><td>${fSpend || fSplit || fCrm ? '✗' : '✓'}</td></tr>`);
    }
    accLg += dayLg; sh += sheet[d] || 0;
  }
  const ok = !bad.spend && !bad.split && !bad.crm, gap = sh - accLg;
  const badge = (pass, label) => `<span class="chk-b ${pass ? 'ok' : 'no'}">${pass ? '✓' : '✗'} ${esc(label)}</span>`;
  return `<div class="panel chk" style="margin-top:14px"><div class="chk-h"><b>${esc(t('chkTitle'))}</b>
    ${badge(!bad.spend, t('chkSpend'))}${badge(!bad.split, t('chkSplit'))}${badge(!bad.crm, t('chkCrm'))}
    <span class="chk-b info">${esc(t('chkSheet'))}: ${num(fU(sh))} ${esc(t('chkVs'))} ${num(fU(accLg))} (${num((gap >= 0 ? '+' : '−') + fU(Math.abs(gap)))})</span></div>
    <details ${ok ? '' : 'open'}><summary>${esc(t('chkMore'))}</summary><div class="tbl-wrap"><table class="mk chk-t"><thead><tr><th>${t('chkDay')}</th><th>${t('platform')}</th><th>${t('chkAcc')}</th><th>${t('chkDash')}</th><th>${t('brandCol')}</th><th>${t('chkTot')}</th><th>${t('chkCrmCol')}</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div></details></div>`;
}

// ---------------- insights ----------------
function insights(cur, prev, nDays) {
  const out = [];
  const add = (kind, score, title, action) => out.push({ kind, score, title, action });
  const pc = (a, b) => fN(Math.abs(a / b - 1) * 100, 0) + '%';
  const minLeads = Math.max(10, nDays * 3);
  // paid platforms
  for (const p of PAID) {
    const c = cur.paid[p], q = prev.paid[p], name = pName(p);
    const cc = div(c.spend, c.crm), qc = div(q.spend, q.crm);
    if (c.crm >= minLeads && q.crm >= minLeads && cc && qc) {
      const r = cc / qc - 1;
      if (r <= -0.15) add('good', -r * Math.sqrt(c.spend), t('iCplGood')(name, pc(cc, qc), fC(cc), fC(qc)), t('aScale')(name));
      else if (r >= 0.15) add('bad', r * Math.sqrt(c.spend), t('iCplBad')(name, pc(cc, qc), fC(cc), fC(qc)), t('aFix')(name));
    }
    if (q.crm >= minLeads && c.crm < q.crm * 0.75 && !(cc && qc && cc / qc - 1 >= 0.15)) add('bad', (1 - c.crm / q.crm) * Math.sqrt(q.crm), t('iLeadsDown')(name, pc(c.crm, q.crm), fN(c.crm)), t('aLeadsDown')(name));
    if (c.spend > 300 && c.native > c.crm * 1.5 && c.native - c.crm > 30 && p !== 'meta') add('bad', (c.native / Math.max(1, c.crm)) * 5, t('iGap')(name, fP(c.native / Math.max(1, c.crm) - 1, 0)), t('aGap')(name));
    const cv = div(c.crm, c.visits), qv = div(q.crm, q.visits);
    if (c.visits > 300 && q.visits > 300 && cv && qv) {
      if (cv / qv - 1 <= -0.25) add('bad', (1 - cv / qv) * 10, t('iCvrDown')(name, fP(cv), fP(qv)), t('aCvrDown')(name));
      else if (cv / qv - 1 >= 0.25) add('good', (cv / qv - 1) * 10, t('iCvrUp')(name, fP(cv), fP(qv)), t('aCvrUp')(name));
    }
  }
  // best vs worst paid platform
  const ranked = PAID.map(p => ({ p, cpl: div(cur.paid[p].spend, cur.paid[p].crm), n: cur.paid[p].crm })).filter(x => x.cpl && x.n >= minLeads).sort((a, b) => a.cpl - b.cpl);
  if (ranked.length >= 2) {
    const b = ranked[0], w = ranked[ranked.length - 1];
    if (b.cpl < w.cpl * 0.7) add('info', 8, t('iShift')(pName(b.p), pName(w.p), fC(b.cpl), fC(w.cpl)), t('aShift')(pName(b.p), pName(w.p)));
  }
  // platform x city moves
  const cityMoves = [];
  for (const [k, c] of Object.entries(cur.paidCity)) {
    const q = prev.paidCity[k]; if (!q || !c.c) continue;
    const cc = div(c.spend, c.crm), qc = div(q.spend, q.crm);
    if (c.crm >= Math.max(8, nDays * 2) && q.crm >= Math.max(8, nDays * 2) && cc && qc) cityMoves.push({ c, r: cc / qc - 1, cc, qc });
  }
  cityMoves.sort((a, b) => a.r - b.r);
  const best = cityMoves[0], worst = cityMoves[cityMoves.length - 1];
  if (best && best.r <= -0.2) add('good', -best.r * 4, t('iCplGood')(`${pName(best.c.p)} · ${cityName(best.c.c)}`, pc(best.cc, best.qc), fC(best.cc), fC(best.qc)), t('aScaleCity')(pName(best.c.p), cityName(best.c.c)));
  if (worst && worst !== best && worst.r >= 0.2) add('bad', worst.r * 4, t('iCplBad')(`${pName(worst.c.p)} · ${cityName(worst.c.c)}`, pc(worst.cc, worst.qc), fC(worst.cc), fC(worst.qc)), t('aFixCity')(pName(worst.c.p), cityName(worst.c.c)));
  // organic platforms
  for (const p of ORG) {
    const c = cur.org[p].leads, q = prev.org[p].leads, name = pName(p);
    if (q >= minLeads / 2 && c >= q * 1.25) add('good', (c / q - 1) * 3, t('iLeadsUp')(name, pc(c, q), fN(c)), t('aLeadsUp')(name));
    else if (q >= minLeads / 2 && c <= q * 0.75) add('bad', (1 - c / q) * 3, t('iLeadsDown')(name, pc(c, q), fN(c)), t('aLeadsDown')(name));
  }
  // WhatsApp
  { const c = div(cur.wa.spend, cur.wa.crm), q = div(prev.wa.spend, prev.wa.crm), name = pName('wa');
    if (cur.wa.crm >= minLeads && prev.wa.crm >= minLeads && c && q) {
      if (c / q - 1 <= -0.15) add('good', (1 - c / q) * 5, t('iCplGood')(name, pc(c, q), fC(c), fC(q)), t('aScale')(name));
      else if (c / q - 1 >= 0.15) add('bad', (c / q - 1) * 5, t('iCplBad')(name, pc(c, q), fC(c), fC(q)), t('aFix')(name));
    }
    if (prev.wa.crm >= minLeads && cur.wa.crm <= prev.wa.crm * 0.75) add('bad', 3, t('iLeadsDown')(name, pc(cur.wa.crm, prev.wa.crm), fN(cur.wa.crm)), t('aLeadsDown')(name));
  }
  // WhatsApp campaign report
  { const c = cplOf(cur.waR.spend, cur.waR.leads), q = cplOf(prev.waR.spend, prev.waR.leads), name = t('waRep');
    if (cur.waR.leads >= minLeads && prev.waR.leads >= minLeads && c && q) {
      if (c / q - 1 <= -0.15) add('good', (1 - c / q) * 5, t('iCplGood')(name, pc(c, q), fC(c), fC(q)), t('aScale')(name));
      else if (c / q - 1 >= 0.15) add('bad', (c / q - 1) * 5, t('iCplBad')(name, pc(c, q), fC(c), fC(q)), t('aFix')(name));
    }
  }
  const order = { bad: 0, good: 1, info: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || b.score - a.score).slice(0, 8);
}

// ---------------- charts ----------------
const charts = {};
function chart(id, cfg) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  const rtl = L === 'ar';
  cfg.options = Object.assign({ maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { family: 'IBM Plex Sans Arabic' } } } } }, cfg.options || {});
  const sc = cfg.options.scales || {};
  if (sc.x) sc.x = Object.assign({ reverse: rtl, grid: { display: false }, ticks: { maxTicksLimit: 14 } }, sc.x);
  for (const k of ['y', 'y2']) if (sc[k]) sc[k] = Object.assign({ position: (k === 'y') !== rtl ? 'left' : 'right', beginAtZero: true, grid: k === 'y' ? { color: 'rgba(29,74,79,.08)' } : { display: false } }, sc[k]);
  charts[id] = new Chart(el, cfg);
}
const chips = (key, opts) => `<div class="trend-tabs">${opts.map(([v, lbl]) => `<button class="chip" data-mk="${key}" data-v="${v}" aria-pressed="${ui[key] === v}">${esc(lbl)}</button>`).join('')}</div>`;

// ---------------- render ----------------
function kpi(label, val, d, sub, st) {
  return `<div class="kpi${st ? ' st-' + st : ''}"><div class="k">${esc(label)}</div><div class="v">${num(val)}</div><div class="t"><span>${sub ? esc(sub) : ''}</span>${d || ''}</div></div>`;
}
function weekStart(iso) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); }

// Lead targets from the Forecast tab: each city's monthly target spread evenly over the month (same rule as Performance)
const GRP = ['paid', 'organic', 'wa'];
const dimOf = mk => new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7), 0)).getUTCDate();
// a group's budget for a city plus its share of the city's marketing overhead (split by budget, same as Performance)
const budOf = (c, g) => { const tot = GRP.reduce((a, k) => a + (c[k].budget || 0), 0); return (c[g].budget || 0) + (tot ? (c.overhead || 0) * (c[g].budget || 0) / tot : 0); };
function targets(ds, from, to) {
  const T = { day: {}, sum: { paid: 0, organic: 0, wa: 0 }, spend: { paid: 0, organic: 0, wa: 0 }, month: { paid: 0, organic: 0, wa: 0 }, budget: { paid: 0, organic: 0, wa: 0 }, mLeads: { paid: 0, organic: 0, wa: 0 }, has: false };
  const fc = mk => ds.months && ds.months[mk] && ds.months[mk].forecast;
  for (let d = from; d <= to; d = addD(d, 1)) {
    const f = fc(d.slice(0, 7)); if (!f) continue;
    const days = f.daysInMonth || dimOf(d.slice(0, 7)), x = T.day[d] = { paid: 0, organic: 0, wa: 0 };
    for (const c of f.cities) for (const g of GRP) { const v = (c[g].leads || 0) / days; x[g] += v; T.sum[g] += v; T.spend[g] += budOf(c, g) / days; }
    T.has = true;
  }
  const f = fc(to.slice(0, 7));
  if (f) for (const c of f.cities) for (const g of GRP) { T.month[g] += c[g].leads || 0; T.mLeads[g] += c[g].leads || 0; T.budget[g] += budOf(c, g); }
  return T;
}
// KPI card with its target inside: value, progress bar against the target to date, % achieved,
// the month target and the change vs the comparison period. what = 'leads' | 'spend'
function tgtCard(label, T, g, what, actual, d) {
  const tg = what === 'spend' ? T.spend[g] : T.sum[g], mt = what === 'spend' ? T.budget[g] : T.month[g];
  const fmt = what === 'spend' ? fU : fN;
  if (!T.has || !tg) return kpi(label, fmt(actual), d);
  const r = actual / tg;
  // leads: more is better; spend: close to the budget is best
  const st = what === 'spend' ? (Math.abs(r - 1) <= 0.1 ? 'good' : Math.abs(r - 1) <= 0.2 ? 'warn' : 'bad') : (r >= 0.98 ? 'good' : r >= 0.9 ? 'warn' : 'bad');
  return `<div class="kpi"><div class="k">${esc(label)}</div><div class="v">${num(fmt(actual))}</div>
    <div class="bar"><i class="${st}" style="width:${Math.max(0, Math.min(100, r * 100))}%"></i></div>
    <div class="t tgt-line"><span>${esc(t('tgtTD'))} <b>${num(fmt(tg))}</b></span><span class="dl ${st}">${num(fP(r, 0))} ${esc(t('achieved'))}</span></div>
    <div class="t"><span>${esc(t('tgtMonth'))} ${num(fmt(mt))}</span>${d || ''}</div></div>`;
}
// Colour code for cost per lead against the month target CPL (budget / leads): green on target, amber within 10%, red beyond
const cplSt = (T, g, a) => { const tg = T.mLeads[g] && T.budget[g] ? T.budget[g] / T.mLeads[g] : 0; if (!T.has || !tg || a == null || !isFinite(a)) return ''; const r = a / tg; return r <= 1.02 ? 'good' : r <= 1.1 ? 'warn' : 'bad'; };
const tgtCplTxt = (T, g) => (T.mLeads[g] && T.budget[g] ? t('tgtCpl') + ' ' + fC(T.budget[g] / T.mLeads[g]) : '');
// Chart.js plugin: writes the stacked total above each day's bar
const stackTotals = { id: 'stackTotals', afterDatasetsDraw(ch) {
  const { ctx } = ch, n = ch.data.labels.length; if (n > 45) return;
  ctx.save(); ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif'; ctx.fillStyle = '#15373a'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  for (let i = 0; i < n; i++) {
    let sum = 0, top = Infinity, x = null;
    ch.data.datasets.forEach((d, k) => {
      if (d.type !== 'bar' || !ch.isDatasetVisible(k)) return;
      const v = Number(d.data[i]) || 0; sum += v;
      const el = ch.getDatasetMeta(k).data[i]; if (!el) return;
      top = Math.min(top, el.y); x = el.x;
    });
    if (sum > 0 && x != null) ctx.fillText(fN(sum), x, top - 3);
  }
  ctx.restore();
} };
// Banner when a data source failed on the server, so empty numbers are never mistaken for zero
function srcWarn(ds) {
  const S = ds.sources || {}, out = [];
  if (S.odoo && S.odoo.mode === 'error') out.push(t('srcOdoo') + (S.odoo.error ? ' (' + S.odoo.error + ')' : ''));
  if (S.ads && S.ads.mode === 'error') out.push(t('srcAds') + ((S.ads.errors || [])[0] ? ' (' + S.ads.errors[0] + ')' : ''));
  return out.length ? `<div class="mk-warn">${out.map(esc).join('<br>')}<br>${esc(t('srcRetry'))}</div>` : '';
}
function waReport(C, P) {
  const W = C.waR, V = P.waR;
  const head = `<div class="tbl-head" style="margin-top:22px"><h3 class="ch">${esc(t('waRep'))}</h3><span class="muted">${esc(t('waRepSub'))}</span></div>`;
  if (!W.n) return head + `<div class="panel"><p class="muted" style="margin:0">${esc(t('waRepNone'))}</p></div>`;
  const dr = x => div(x.delivered, x.sent), sr = x => div(x.seen, x.delivered), lr = x => div(x.leads, x.delivered), cpm = x => (x.delivered ? x.spend / x.delivered * 1000 : null);
  const kp = `<div class="kpis">
      ${kpi(t('sent'), fN(W.sent), delta(W.sent, V.sent, 'up', 100))}
      ${kpi(t('delivered'), fN(W.delivered), delta(W.delivered, V.delivered, 'up', 100), t('delivRate') + ' ' + fP(dr(W), 1))}
      ${kpi(t('seen'), fN(W.seen), delta(W.seen, V.seen, 'up', 100), t('seenRate') + ' ' + fP(sr(W), 1))}
      ${kpi(t('repLeads'), fN(W.leads), delta(W.leads, V.leads, 'up', 5), t('leadRate') + ' ' + fP(lr(W), 2))}
      ${kpi(t('repSpend'), fU(W.spend), delta(W.spend, V.spend, 'neutral'))}
      ${kpi(t('repCpl'), fC(cplOf(W.spend, W.leads)), delta(cplOf(W.spend, W.leads), cplOf(V.spend, V.leads), 'down'))}
      ${kpi(t('cpm'), fC(cpm(W)), delta(cpm(W), cpm(V), 'down'))}
      ${kpi(t('crmLeads'), fN(C.wa.crm), delta(C.wa.crm, P.wa.crm, 'up', 5))}
    </div>`;
  const row = (label, x, q) => `<td>${num(fU(x.spend))}</td><td>${num(fN(x.sent))}</td><td>${num(fN(x.delivered))}</td><td>${num(fP(dr(x), 1))}</td><td>${num(fN(x.seen))}</td><td>${num(fP(sr(x), 1))}</td>
      <td>${num(fN(x.leads))}${q ? delta(x.leads, q.leads, 'up', 5) : ''}</td><td>${num(fP(lr(x), 2))}</td><td>${num(fC(cplOf(x.spend, x.leads)))}${q ? delta(cplOf(x.spend, x.leads), cplOf(q.spend, q.leads), 'down') : ''}</td>`;
  const cities = Object.keys(C.waRCity).sort((a, b) => C.waRCity[b].leads - C.waRCity[a].leads || C.waRCity[b].sent - C.waRCity[a].sent);
  const crm = c => (C.waCity[c] && C.waCity[c].crm) || 0;
  const tbl = `<div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk"><thead><tr><th>${t('city')}</th><th>${t('spend')}</th><th>${t('sent')}</th><th>${t('delivered')}</th><th>${t('delivRate')}</th><th>${t('seen')}</th><th>${t('seenRate')}</th><th>${t('repLeads')}</th><th>${t('leadRate')}</th><th>${t('repCpl')}</th><th>${t('crmLeads')}</th></tr></thead>
      <tbody>${cities.map(c => `<tr><td>${esc(cityName(c))}</td>${row(c, C.waRCity[c], P.waRCity[c])}<td>${num(fN(crm(c)))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>${esc(t('total'))}</td>${row('', W, V)}<td>${num(fN(C.wa.crm))}</td></tr></tfoot></table></div></div>`;
  return head + kp + tbl + `<div class="panel trend-panel" style="margin-top:14px"><div class="trend-cw"><canvas id="mkWaRep"></canvas></div></div>`;
}

const fDay = d => AwonDays.day(d, L);
const fRange = (a, b) => AwonDays.range(a, b, L);
const cDay = d => AwonDays.chart(d, L);
// Referral leads (Odoo sources tagged "ref:<id>:<name>" by the server). Raw Odoo counts, not scaled to the Daily sheet.
function refAgg(ds, from, to) {
  const R = { leads: 0, won: 0, kg: 0, all: 0, src: {}, city: {}, day: {} };
  const bump = (o, k) => o[k] || (o[k] = { leads: 0, won: 0, kg: 0 });
  for (const [d, c, g, plat, won, n, kg] of ((ds.odoo && ds.odoo.rows) || [])) {
    if (d < from || d > to) continue;
    R.all += n;
    if (!(typeof plat === 'string' && plat.startsWith('ref:'))) continue;
    const name = plat.split(':').slice(2).join(':') || plat;
    for (const x of [R, bump(R.src, name), bump(R.city, c || 'unknown')]) { x.leads += n; if (won) { x.won += n; x.kg += kg; } }
    const dd = R.day[d] || (R.day[d] = {}); dd[name] = (dd[name] || 0) + n;
  }
  return R;
}
function render({ ds, from, to, lang, perf, cmp }) {
  L = lang === 'ar' ? 'ar' : 'en';
  const root = $('#mkt'); if (!root) return;
  if (!ds) { root.innerHTML = ''; return; }
  // use complete days only (today is partial)
  const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  let end = to >= today && from < today ? addD(today, -1) : to;
  // stop at the last day filled in the Daily tab so sheet spend and CRM leads cover the same days
  const lastRep = perf && perf.range && perf.range.lastReported;
  if (lastRep && lastRep < end && lastRep >= from) end = lastRep;
  const n = days(from, end);
  // comparison period from the "Compare to" control; insights still use the previous period when it's off
  // cmp is a mode ('prev' | 'month' | 'off') or custom dates { from, to } picked in the calendar
  const custom = !!cmp && typeof cmp === 'object';
  const mode = custom ? 'custom' : cmp || 'prev';
  const cr = custom ? cmp : window.AwonCalc && AwonCalc.cmpRange ? AwonCalc.cmpRange(mode === 'off' ? 'prev' : mode, from, end, (ds.firstMonth || '2026-02') + '-01') : null;
  CMP_ON = mode !== 'off' && !!cr;
  const pFrom = cr ? cr.from : addD(from, -n), pTo = cr ? cr.to : addD(from, -1);
  const vsTxt = CMP_ON ? t('vsR')(fRange(pFrom, pTo)) : '';
  const T = targets(ds, from, end);
  const C = aggregate(ds, from, end), P = aggregate(ds, pFrom, pTo);
  const RC = refAgg(ds, from, end), RP = refAgg(ds, pFrom, pTo);
  const refRow = (label, x, q) => `<tr><td>${esc(label)}</td><td>${num(fN(x.leads))}${q ? delta(x.leads, q.leads, 'up', 5) : ''}</td><td>${num(fP(div(x.leads, RC.leads), 0))}</td><td>${num(fN(x.won))}</td><td>${num(fP(div(x.won, x.leads), 0))}</td><td>${num(fN(x.kg))}</td></tr>`;
  const refHead = first => `<thead><tr><th>${esc(first)}</th><th>${t('leads')}</th><th>${t('share')}</th><th>${t('pickups')}</th><th>${t('pickupRate')}</th><th>${t('kg')}</th></tr></thead>`;
  const refSrcRows = Object.entries(RC.src).sort((a, b) => b[1].leads - a[1].leads).map(([k, x]) => refRow(k, x, RP.src[k] || { leads: 0 })).join('');
  const refCityRows = Object.entries(RC.city).sort((a, b) => b[1].leads - a[1].leads).map(([k, x]) => refRow(k === 'unknown' ? t('national') : cityName(k), x)).join('');
  const refTot = refRow(t('total'), RC, RP).replace('<tr>', '<tr class="tot">');
  const refHtml = `<section><div class="sec-h"><h2>${t('referral')}</h2><p>${esc(vsTxt)}</p></div>
    <div class="kpis">
      ${kpi(t('refLeads'), fN(RC.leads), delta(RC.leads, RP.leads, 'up', 5))}
      ${kpi(t('refShare'), fP(div(RC.leads, RC.all), 2), delta(div(RC.leads, RC.all), div(RP.leads, RP.all)))}
      ${kpi(t('refPickups'), fN(RC.won), delta(RC.won, RP.won, 'up', 5))}
      ${kpi(t('refRate'), fP(div(RC.won, RC.leads), 0), delta(div(RC.won, RC.leads), div(RP.won, RP.leads)))}
      ${kpi(t('refKg'), fN(RC.kg), delta(RC.kg, RP.kg, 'up', 50))}
    </div>
    ${RC.leads ? `<div class="panel trend-panel" style="margin-top:14px"><h3 class="ch" style="padding:16px 18px 0">${t('refDaily')}</h3><div class="trend-cw"><canvas id="mkRef"></canvas></div></div>
    <div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk">${refHead(t('source'))}<tbody>${refSrcRows}</tbody><tfoot>${refTot}</tfoot></table></div></div>
    <div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk">${refHead(t('city'))}<tbody>${refCityRows}</tbody></table></div></div>`
      : `<div class="panel" style="margin-top:14px;padding:16px 18px;color:var(--muted)">${esc(t('refNone'))}</div>`}
    <p class="note" style="margin-top:10px;color:var(--muted);font-size:12px">${esc(t('refNote'))}</p>
  </section>`;
  const pt = C.paidT, pp = P.paidT;

  // --- insights
  const ins = insights(C, P, n);
  const insHtml = ins.length ? ins.map(i => `<div class="ins ${i.kind}"><div class="ins-t">${esc(i.title)}</div><div class="ins-a">${esc(i.action)}</div></div>`).join('')
    : `<div class="ins info"><div class="ins-t">${esc(t('noInsights'))}</div></div>`;

  // --- paid
  const paidRow = (p, x, q, cls = '') => {
    const ccpl = cplOf(x.spend, x.crm), cpm = x.impr ? x.spend / x.impr * 1000 : null, lctr = div(x.clicks, x.impr), gap = x.crm && x.native ? x.native / x.crm - 1 : null, cvr = div(x.crm, x.visits);
    return `<tr class="${cls}"><td>${p === 'total' ? esc(t('total')) : `<span class="plat"><i style="background:${COL[p]}"></i>${esc(pName(p))}</span>`}</td>
      <td>${num(fU(x.spend))}${delta(x.spend, q.spend, 'neutral')}</td>
      <td>${num(fN(x.crm))}${delta(x.crm, q.crm, 'up', 5)}</td>
      <td>${num(fC(ccpl))}${delta(ccpl, cplOf(q.spend, q.crm), 'down')}</td>
      <td>${num(fC(cpm))}${delta(cpm, q.impr ? q.spend / q.impr * 1000 : null, 'down')}</td>
      <td>${num(fP(lctr, 2))}${delta(lctr, div(q.clicks, q.impr), 'up')}</td>
      <td class="${gap != null && Math.abs(gap) > 0.5 ? 'warnc' : ''}">${num(gap == null ? '-' : (gap > 0 ? '+' : '') + fP(gap, 0))}</td>
      <td>${num(fN(x.clicks))}</td>
      <td>${num(fP(cvr, 2))}${delta(cvr, div(q.crm, q.visits), 'up')}<span class="sub">${num(fN(x.visits))} ${esc(t('sessions'))}</span></td>
      <td class="muted">${num(p === 'untagged' ? '-' : fU(x.brand))}</td></tr>`;
  };
  const paidHead = `<thead><tr><th>${t('platform')}</th><th>${t('spend')}</th><th>${t('crmLeads')}</th><th>${t('crmCpl')}</th><th>${t('cpmCol')}</th><th>${t('lctr')}</th><th>${t('gap')}</th><th>${t('clicks')}</th><th>${t('cvrCol')}</th><th>${t('brandCol')}</th></tr></thead>`;
  const paidRows = [...PAID, 'untagged'].filter(p => p !== 'untagged' || C.paid.untagged.crm || C.paid.untagged.visits).map(p => paidRow(p, C.paid[p], P.paid[p])).join('');
  // data checks: the table must equal the ad accounts and Odoo, day by day
  const chkHtml = dataChecks(ds, C, from, end);
  // paid by city
  const cityPlat = live(C).includes(ui.cityPlat) ? ui.cityPlat : 'all';
  const pcAgg = {}, pcPrev = {};
  const fold = (src, dst) => { for (const x of Object.values(src)) { if (cityPlat !== 'all' && x.p !== cityPlat) continue; const o = dst[x.c] || (dst[x.c] = blankP()); for (const k of Object.keys(o)) o[k] += x[k] || 0; } };
  fold(C.paidCity, pcAgg); fold(P.paidCity, pcPrev);
  const pcRows = Object.entries(pcAgg).sort((a, b) => b[1].spend - a[1].spend || b[1].crm - a[1].crm).map(([c, x]) => {
    const q = pcPrev[c] || blankP(); const cpl = cplOf(x.spend, x.crm);
    return `<tr><td>${esc(cityName(c))}</td><td>${num(fU(x.spend))}${delta(x.spend, q.spend, 'neutral')}</td><td>${num(fN(x.crm))}${delta(x.crm, q.crm, 'up', 5)}</td><td>${num(fN(x.native))}</td>
      <td>${num(fC(cpl))}${delta(cpl, cplOf(q.spend, q.crm), 'down')}</td><td>${num(fC(cplOf(x.spend, x.native)))}</td><td>${num(fN(x.visits))}</td><td>${num(fP(div(x.crm, x.visits), 2))}</td></tr>`;
  }).join('');
  const pcTot = Object.values(pcAgg).reduce((o, x) => { for (const k of Object.keys(o)) o[k] += x[k]; return o; }, blankP());

  // --- organic
  const ot = C.orgT, op = P.orgT;
  const orgRows = ORG.map(p => {
    const x = C.org[p], q = P.org[p];
    return `<tr><td><span class="plat"><i style="background:${COL[p]}"></i>${esc(pName(p))}</span></td>
      <td>${num(fN(x.leads))}${delta(x.leads, q.leads, 'up', 5)}</td><td>${num(fP(div(x.leads, ot.leads), 0))}</td>
      <td>${p === 'o_other' ? '-' : num(fN(x.visits))}</td><td>${p === 'o_other' ? '-' : num(fP(div(x.leads, x.visits), 2))}</td>
      <td>${p === 'o_other' ? '-' : num(fU(x.spend))}</td><td>${p === 'o_other' ? '-' : num(fC(div(x.spend, x.leads)))}${p === 'o_other' ? '' : delta(div(x.spend, x.leads), div(q.spend, q.leads), 'down')}</td></tr>`;
  }).join('');

  // --- cities (daily sheet style)
  const cityKeys = Object.keys(C.sheetCity).sort((a, b) => (C.sheetCity[b].ps + C.sheetCity[b].os + C.sheetCity[b].ws) - (C.sheetCity[a].ps + C.sheetCity[a].os + C.sheetCity[a].ws));
  const grpCells = (s, q) => [['pl', 'ps'], ['ol', 'os'], ['wl', 'ws']].map(([l, sp]) =>
    `<td class="gs">${num(fU(s[sp]))}</td><td>${num(fN(s[l]))}${q ? delta(s[l], q[l], 'up', 5) : ''}</td><td>${num(fC(div(s[sp], s[l])))}${q ? delta(div(s[sp], s[l]), div(q[sp], q[l]), 'down') : ''}</td>`).join('') +
    `<td class="gs">${num(fU(s.ps + s.os + s.ws))}</td><td>${num(fN(s.pl + s.ol + s.wl))}</td><td>${num(fC(div(s.ps + s.os + s.ws, s.pl + s.ol + s.wl)))}</td>`;
  const sumS = list => list.reduce((o, s) => { for (const k of Object.keys(o)) o[k] += s[k]; return o; }, { pl: 0, ps: 0, ol: 0, os: 0, wl: 0, ws: 0 });
  const grpHead = (first) => `<thead><tr><th rowspan="2">${first}</th><th colspan="3" class="gh paid">${t('paid')}</th><th colspan="3" class="gh org">${t('organic')}</th><th colspan="3" class="gh wa">${t('wa')}</th><th colspan="3" class="gh tot">${t('total')}</th></tr>
    <tr>${[0, 1, 2, 3].map(() => `<th class="gs">${t('spend')}</th><th>${t('leads')}</th><th>${t('cpl')}</th>`).join('')}</tr></thead>`;
  const waRepHtml = waReport(C, P);
  const cityTable = grpHead(t('city')) + '<tbody>' + cityKeys.map(c => `<tr><td>${esc(cityName(c))}</td>${grpCells(C.sheetCity[c], P.sheetCity[c])}</tr>`).join('') + '</tbody>' +
    `<tfoot><tr><td>${esc(t('total'))}</td>${grpCells(sumS(Object.values(C.sheetCity)), sumS(Object.values(P.sheetCity)))}</tr></tfoot>`;
  // daily sheet
  const dayCity = ui.dayCity;
  const dates = Object.keys(C.days).filter(d => d >= from && d <= end).sort().reverse();
  const dayRows = dates.map(d => { const sh = C.days[d].sheet; const s = dayCity === 'all' ? sumS(Object.values(sh)) : (sh[dayCity] || sumS([])); return `<tr><td>${esc(d)}</td>${grpCells(s)}</tr>`; }).join('');
  const dayTotal = dates.reduce((o, d) => { const sh = C.days[d].sheet; const s = dayCity === 'all' ? sumS(Object.values(sh)) : (sh[dayCity] || sumS([])); for (const k of Object.keys(o)) o[k] += s[k]; return o; }, sumS([]));
  const dayCities = [...new Set(Object.values(C.days).flatMap(D => Object.keys(D.sheet)))];

  // --- weekly cohorts (last 8 weeks up to the range end)
  const wEnd = weekStart(end), weeks = Array.from({ length: 8 }, (_, i) => addD(wEnd, -7 * (7 - i)));
  const W = aggregate(ds, weeks[0], end);
  const wk = {}; const srcs = [...live(W), 'o_web', 'o_meta', 'o_tiktok', 'wa'];
  for (const [d, D] of Object.entries(W.days)) {
    const w = weekStart(d); if (w < weeks[0]) continue;
    const o = wk[w] || (wk[w] = {});
    for (const p of PAID) { const x = D.paid[p]; if (!x) continue; const y = o[p] || (o[p] = { s: 0, l: 0 }); y.s += x.spend; y.l += x.crm; }
    for (const p of ['o_web', 'o_meta', 'o_tiktok']) { const x = D.org[p]; const y = o[p] || (o[p] = { s: 0, l: 0 }); if (x) y.l += x.leads; }
    const y = o.wa || (o.wa = { s: 0, l: 0 }); y.s += D.waSpend; y.l += D.waCrm;
  }
  const cm = ui.cohortMetric;
  const cellVal = x => !x ? null : cm === 'cpl' ? cplOf(x.s, x.l) : cm === 'leads' ? x.l : x.s;
  const cohortRows = srcs.map(p => {
    const vals = weeks.map(w => cellVal(wk[w] && wk[w][p]));
    const ok = vals.filter(v => v != null && isFinite(v)); const avg = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
    const cell = v => { if (v == null || !avg) return '<td>-</td>'; const r = v / avg - 1; const good = cm === 'cpl' ? r < 0 : r > 0; const a = Math.min(1, Math.abs(r) * 2);
      return `<td style="background:${good ? `rgba(12,163,157,${(0.06 + a * 0.5).toFixed(2)})` : `rgba(181,78,55,${(0.05 + a * 0.4).toFixed(2)})`}">${num(cm === 'cpl' ? fC(v) : cm === 'leads' ? fN(v) : fU(v))}</td>`; };
    if (cm === 'cpl' && ['o_web', 'o_meta', 'o_tiktok'].includes(p)) return '';
    return `<tr><td><span class="plat"><i style="background:${COL[p]}"></i>${esc(pName(p))}</span></td>${vals.map(cell).join('')}</tr>`;
  }).join('');
  // weekday breakdown (selected period)
  const wd = Array.from({ length: 7 }, () => ({ n: 0, paid: 0, paidS: 0, org: 0, wa: 0, waS: 0 }));
  for (const [d, D] of Object.entries(C.days)) { const x = wd[new Date(d + 'T00:00:00Z').getUTCDay()]; x.n++; x.paid += D.paidCrm; x.paidS += D.paidSpend; x.org += D.orgLeads; x.wa += D.waCrm; x.waS += D.waSpend; }
  const wdNames = L === 'ar' ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wdRow = (lbl, f, fmt) => `<tr><td>${esc(lbl)}</td>${wd.map(x => `<td>${num(x.n ? fmt(f(x)) : '-')}</td>`).join('')}</tr>`;
  // city x platform CPL heat
  const cities2 = [...new Set(Object.values(C.paidCity).map(x => x.c))].filter(Boolean);
  const LP = live(C);
  const cpAll = LP.map(p => div(C.paid[p].spend, C.paid[p].crm));
  const heatCell = (x, ref) => { const v = x ? div(x.spend, x.crm) : null; if (v == null || !ref || !x || x.crm < 5) return `<td>${num(v == null ? '-' : fC(v))}</td>`; const r = v / ref - 1, a = Math.min(1, Math.abs(r) * 2);
    return `<td style="background:${r < 0 ? `rgba(12,163,157,${(0.06 + a * 0.5).toFixed(2)})` : `rgba(181,78,55,${(0.05 + a * 0.4).toFixed(2)})`}">${num(fC(v))}<span class="sub">${num(fN(x.crm))}</span></td>`; };

  // pace per city: cumulative Daily-sheet leads vs cumulative forecast daily target ("Daily Leads" column)
  const paceDays = Object.keys(C.days).filter(d => d >= from && d <= end).sort();
  const cityTgt = (d, c) => { const f = ds.months && ds.months[d.slice(0, 7)] && ds.months[d.slice(0, 7)].forecast; const x = f && f.cities.find(y => y.city === c);
    return !x ? 0 : x.dailyLeads || (x.totalLeads || 0) / (f.daysInMonth || dimOf(d.slice(0, 7))); };
  const paceKeys = [...new Set([...Object.keys(C.sheetCity), ...paceDays.flatMap(d => ((ds.months[d.slice(0, 7)] || {}).forecast || { cities: [] }).cities.map(y => y.city))])]
    .filter(c => c && c !== 'unknown' && paceDays.some(d => cityTgt(d, c) > 0));
  const pace = paceKeys.map(c => { let a = 0, t = 0; const act = [], tgt = [];
    for (const d of paceDays) { const x = C.days[d].sheet[c]; a += x ? x.pl + x.ol + x.wl : 0; t += cityTgt(d, c); act.push(a); tgt.push(Math.round(t)); }
    return { c, act, tgt, pct: t ? a / t : null }; }).sort((x, y) => y.tgt[y.tgt.length - 1] - x.tgt[x.tgt.length - 1]);
  if (pace.length > 1) pace.unshift({ c: 'total', act: paceDays.map((_, i) => pace.reduce((s, p) => s + p.act[i], 0)), tgt: paceDays.map((_, i) => pace.reduce((s, p) => s + p.tgt[i], 0)) });
  if (pace[0] && pace[0].c === 'total') { const k = pace[0]; k.pct = k.tgt[k.tgt.length - 1] ? k.act[k.act.length - 1] / k.tgt[k.tgt.length - 1] : null; }
  const paceCol = p => p == null ? '#9bb7b9' : p >= 1 ? '#0ca39d' : p >= 0.9 ? '#eda737' : '#b54e37';
  const paceHtml = pace.length && paceDays.length > 1 ? `<div class="panel" style="margin-top:14px"><h3 class="ch" style="padding:16px 18px 0">${t('paceTitle')}</h3><p class="trend-note" style="padding:2px 18px 0">${esc(t('paceSub'))}</p>
    <div class="pace-grid">${pace.map((p, i) => `<div class="pace-c"><div class="pace-h"><b>${esc(p.c === 'total' ? t('total') : cityName(p.c))}</b><span style="color:${paceCol(p.pct)}">${num(p.pct == null ? '-' : fP(p.pct, 0))}</span><small>${num(fN(p.act[p.act.length - 1]))} / ${num(fN(p.tgt[p.tgt.length - 1]))}</small></div><div class="pace-w"><canvas id="mkPace${i}"></canvas></div></div>`).join('')}</div></div>` : '';

  root.innerHTML = `${srcWarn(ds)}
  <p class="st-legend"><i class="g"></i><i class="w"></i><i class="b"></i>${esc(t('stLegend'))}</p>
  <section><div class="sec-h"><h2>${t('paid')}</h2><p>${esc(vsTxt)}</p></div>${C.alloc === 'crm' ? `<div class="mk-warn">${esc(t('noAds'))}</div>` : ''}
    <div class="kpis">
      ${tgtCard(t('spend'), T, 'paid', 'spend', pt.spend, delta(pt.spend, pp.spend, 'neutral'))}
      ${tgtCard(t('crmLeads'), T, 'paid', 'leads', pt.crm, delta(pt.crm, pp.crm, 'up', 5))}
      ${kpi(t('nativeLeads'), fN(pt.native), delta(pt.native, pp.native, 'up', 5))}
      ${kpi(t('crmCpl'), fC(div(pt.spend, pt.crm)), delta(div(pt.spend, pt.crm), div(pp.spend, pp.crm), 'down'), tgtCplTxt(T, 'paid'), cplSt(T, 'paid', div(pt.spend, pt.crm)))}
      ${kpi(t('nativeCpl'), fC(div(pt.spend, pt.native)), delta(div(pt.spend, pt.native), div(pp.spend, pp.native), 'down'))}
      ${kpi(t('paidVisits'), fN(pt.visits), delta(pt.visits, pp.visits))}
      ${kpi(t('cvr'), fP(div(pt.crm, pt.visits), 2), delta(div(pt.crm, pt.visits), div(pp.crm, pp.visits)))}
    </div>
    <div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk">${paidHead}<tbody>${paidRows}</tbody><tfoot>${paidRow('total', pt, pp)}</tfoot></table></div></div>
    ${chkHtml}
    <div class="panel trend-panel" style="margin-top:14px">${chips('paidView', [['leads', t('vLeads')], ['cpl', t('vCpl')], ['gap', t('vGap')], ['visits', t('vVisits')]])}<div class="trend-cw"><canvas id="mkPaid"></canvas></div></div>
    <div class="panel" style="margin-top:14px"><div class="tbl-head">${chips('cityPlat', [['all', t('allPlat')], ...LP.map(p => [p, pName(p)])])}</div>
      <div class="tbl-wrap"><table class="mk"><thead><tr><th>${t('city')}</th><th>${t('spend')}</th><th>${t('crmLeads')}</th><th>${t('nativeLeads')}</th><th>${t('crmCpl')}</th><th>${t('nativeCpl')}</th><th>${t('paidVisits')}</th><th>${t('cvr')}</th></tr></thead>
      <tbody>${pcRows}</tbody><tfoot><tr><td>${esc(t('total'))}</td><td>${num(fU(pcTot.spend))}</td><td>${num(fN(pcTot.crm))}</td><td>${num(fN(pcTot.native))}</td><td>${num(fC(div(pcTot.spend, pcTot.crm)))}</td><td>${num(fC(div(pcTot.spend, pcTot.native)))}</td><td>${num(fN(pcTot.visits))}</td><td>${num(fP(div(pcTot.crm, pcTot.visits), 2))}</td></tr></tfoot></table></div></div>
  </section>

  <section><div class="sec-h"><h2>${t('organic')}</h2><p>${esc(vsTxt)}</p></div>
    <div class="kpis">
      ${tgtCard(t('spend'), T, 'organic', 'spend', ot.spend, delta(ot.spend, op.spend, 'neutral'))}
      ${kpi(t('orgVisits'), fN(ot.visits), delta(ot.visits, op.visits))}
      ${kpi(t('cvr'), fP(div(ot.webLeads, ot.visits), 2), delta(div(ot.webLeads, ot.visits), div(op.webLeads, op.visits)))}
      ${tgtCard(t('leads'), T, 'organic', 'leads', ot.leads, delta(ot.leads, op.leads, 'up', 5))}
      ${kpi(t('cpl'), fC(div(ot.spend, ot.leads)), delta(div(ot.spend, ot.leads), div(op.spend, op.leads), 'down'), tgtCplTxt(T, 'organic'), cplSt(T, 'organic', div(ot.spend, ot.leads)))}
    </div>
    <div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk"><thead><tr><th>${t('source')}</th><th>${t('leads')}</th><th>${t('share')}</th><th>${t('orgVisits')}</th><th>${t('cvr')}</th><th>${t('spend')}</th><th>${t('cpl')}</th></tr></thead>
      <tbody>${orgRows}</tbody><tfoot><tr><td>${esc(t('total'))}</td><td>${num(fN(ot.leads))}${delta(ot.leads, op.leads, 'up', 5)}</td><td>100%</td><td>${num(fN(ot.visits))}</td><td>${num(fP(div(ot.webLeads, ot.visits), 2))}</td><td>${num(fU(ot.spend))}</td><td>${num(fC(div(ot.spend, ot.leads)))}</td></tr></tfoot></table></div></div>
    <div class="panel trend-panel" style="margin-top:14px">${chips('orgView', [['leads', t('vLeads')], ['visits', t('vVisits')]])}<div class="trend-cw"><canvas id="mkOrg"></canvas></div></div>
  </section>

  <section><div class="sec-h"><h2>${t('wa')}</h2><p>${esc(vsTxt)}</p></div>
    <div class="kpis">
      ${tgtCard(t('spend'), T, 'wa', 'spend', C.wa.spend, delta(C.wa.spend, P.wa.spend, 'neutral'))}
      ${tgtCard(t('crmLeads'), T, 'wa', 'leads', C.wa.crm, delta(C.wa.crm, P.wa.crm, 'up', 5))}
      ${kpi(t('cpl'), fC(div(C.wa.spend, C.wa.crm)), delta(div(C.wa.spend, C.wa.crm), div(P.wa.spend, P.wa.crm), 'down'), tgtCplTxt(T, 'wa'), cplSt(T, 'wa', div(C.wa.spend, C.wa.crm)))}
    </div>
    <div class="panel trend-panel" style="margin-top:14px"><div class="trend-cw"><canvas id="mkWa"></canvas></div></div>
    ${waRepHtml}
  </section>

  ${refHtml}

  <section><div class="sec-h"><h2>${t('cities')}</h2></div>
    <div class="panel trend-panel">${chips('cityView', [['mix', t('vCityMix')], ['trend', t('vCityTrend')]])}<div class="trend-cw"><canvas id="mkCity"></canvas></div></div>
    ${paceHtml}
    <div id="mkDrivers"></div>
    <div class="panel" style="margin-top:14px"><div class="tbl-wrap"><table class="mk grp">${cityTable}</table></div></div>
    <div class="panel" style="margin-top:14px"><div class="tbl-head"><h3 class="ch">${t('daily')}</h3>${chips('dayCity', [['all', t('allCities')], ...dayCities.map(c => [c, cityName(c)])])}</div>
      <div class="tbl-wrap tall"><table class="mk grp">${grpHead(t('date'))}<tbody>${dayRows}</tbody><tfoot><tr><td>${esc(t('total'))}</td>${grpCells(dayTotal)}</tr></tfoot></table></div></div>
  </section>

  <section><div class="sec-h"><h2>${t('cohorts')}</h2></div>
    <div class="panel"><div class="tbl-head"><h3 class="ch">${t('cohortTitle')}</h3>${chips('cohortMetric', [['cpl', t('mCpl')], ['leads', t('mLeads')], ['spend', t('mSpend')]])}</div>
      <div class="tbl-wrap"><table class="mk cohort"><thead><tr><th>${t('source')}</th>${weeks.map(w => `<th>${num(w.slice(5))}</th>`).join('')}</tr></thead><tbody>${cohortRows}</tbody></table></div>
      <p class="trend-note" style="padding:0 18px 14px">${esc(t('cohortNote'))}</p></div>
    <div id="mkHours" style="margin-top:14px"></div>
    <div class="grid2" style="margin-top:14px">
      <div class="panel"><h3 class="ch" style="padding:16px 18px 0">${t('weekdayTitle')}</h3><div class="tbl-wrap"><table class="mk"><thead><tr><th></th>${wdNames.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>
        ${wdRow(t('paid') + ': ' + t('crmLeads'), x => x.paid / x.n, v => fN(v))}
        ${wdRow(t('paid') + ': ' + t('crmCpl'), x => div(x.paidS, x.paid), fC)}
        ${wdRow(t('organic') + ': ' + t('leads'), x => x.org / x.n, v => fN(v))}
        ${wdRow(t('wa') + ': ' + t('crmLeads'), x => x.wa / x.n, v => fN(v))}
        ${wdRow(t('wa') + ': ' + t('cpl'), x => cplOf(x.waS, x.wa), fC)}
      </tbody></table></div></div>
      <div class="panel"><h3 class="ch" style="padding:16px 18px 0">${t('cityPlatTitle')}</h3><div class="tbl-wrap"><table class="mk cohort"><thead><tr><th>${t('city')}</th>${LP.map(p => `<th>${esc(pName(p))}</th>`).join('')}</tr></thead><tbody>
        ${cities2.map(c => `<tr><td>${esc(cityName(c))}</td>${LP.map((p, i) => heatCell(C.paidCity[p + '|' + c], cpAll[i])).join('')}</tr>`).join('')}
      </tbody></table></div></div>
    </div>
  </section>

  <section><div class="sec-h"><h2>${t('winTitle')}</h2><p>${esc(t('winSub'))}</p></div><div id="winners" class="win-grid"><div class="win-msg">${esc(t('winLoading'))}</div></div></section>

  <section><div class="sec-h"><h2>${t('insights')}</h2><p>${esc(t('insightsSub')(n, `${pFrom} → ${pTo}`))}</p></div><div class="ins-grid">${insHtml}</div></section>
  <ul class="notes">${['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'].map(k => `<li>${esc(t(k))}</li>`).join('')}${(ds.notes || []).map(e => `<li>${esc(e)}</li>`).join('')}${((ds.sources && ds.sources.ads && ds.sources.ads.errors) || []).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`;

  loadWinners(from, to);

  // --- charts
  const ds_ = Object.keys(C.days).filter(d => d >= from && d <= end).sort();
  const lbl = ds_.map(cDay), dense = ds_.length > 45;
  const line = (label, data, color, axis = 'y', w = 2, dash) => ({ type: 'line', label, data, borderColor: color, backgroundColor: color, pointRadius: dense ? 0 : 2, borderWidth: w, tension: .25, yAxisID: axis, borderDash: dash, spanGaps: true, order: 0 });
  const bar = (label, data, color, stack) => ({ type: 'bar', label, data, backgroundColor: color, borderRadius: 2, stack, order: 1 });
  const G = d => C.days[d];
  const tgtLine = g => (T.has ? [line(t('tgtLine'), ds_.map(d => (T.day[d] ? Math.round(T.day[d][g]) : null)), '#b54e37', 'y', 2, [6, 4])] : []);
  if (ui.paidView === 'cpl') chart('mkPaid', { data: { labels: lbl, datasets: [
      line(t('total'), ds_.map(d => div(G(d).paidSpend, G(d).paidCrm)), '#15373a', 'y', 3),
      ...LP.map(p => line(pName(p), ds_.map(d => { const x = G(d).paid[p]; return x ? div(x.spend, x.crm) : null; }), COL[p], 'y', 1.75))] },
    options: { scales: { x: {}, y: { ticks: { callback: v => '$' + fN(v, 2) } } } } });
  else if (ui.paidView === 'gap') chart('mkPaid', { data: { labels: lbl, datasets: [
      bar(t('crmLeads'), ds_.map(d => G(d).paidCrm), '#0ca39d'), bar(t('nativeLeads'), ds_.map(d => G(d).paidNative), 'rgba(237,167,55,.75)'),
      line(t('crmCpl'), ds_.map(d => div(G(d).paidSpend, G(d).paidCrm)), '#1d4a4f', 'y2'), line(t('nativeCpl'), ds_.map(d => div(G(d).paidSpend, G(d).paidNative)), '#eda737', 'y2', 2, [5, 4])] },
    options: { scales: { x: {}, y: { ticks: { callback: v => fN(v) } }, y2: { ticks: { callback: v => '$' + fN(v, 2) } } } } });
  else if (ui.paidView === 'visits') chart('mkPaid', { data: { labels: lbl, datasets: [
      ...LP.map(p => bar(pName(p), ds_.map(d => { const x = G(d).paid[p]; return x ? x.visits : 0; }), COL[p], 'v')),
      line(t('cvr'), ds_.map(d => div(G(d).paidCrm, G(d).paidVisits)), '#15373a', 'y2', 2.5)] },
    options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => fN(v) } }, y2: { ticks: { callback: v => fP(v, 0) } } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.dataset.yAxisID === 'y2' ? fP(c.raw, 2) : fN(c.raw)}` } } } } });
  else chart('mkPaid', { data: { labels: lbl, datasets: [
      ...[...LP, 'untagged'].map(p => bar(pName(p), ds_.map(d => { const x = G(d).paid[p]; return x ? x.crm : 0; }), COL[p], 'l')),
      ...tgtLine('paid'),
      line(t('crmCpl'), ds_.map(d => div(G(d).paidSpend, G(d).paidCrm)), '#15373a', 'y2', 2.5)] }, plugins: [stackTotals],
    options: { layout: { padding: { top: 16 } }, scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => fN(v) } }, y2: { ticks: { callback: v => '$' + fN(v, 2) } } } } });

  if (ui.orgView === 'visits') chart('mkOrg', { data: { labels: lbl, datasets: [
      bar(t('orgVisits'), ds_.map(d => G(d).orgVisits), 'rgba(12,163,157,.8)'),
      line(t('cvr'), ds_.map(d => { const D = G(d); const l = ['o_web', 'o_meta', 'o_tiktok', 'o_snap'].reduce((a, p) => a + ((D.org[p] && D.org[p].leads) || 0), 0); return div(l, D.orgVisits); }), '#15373a', 'y2', 2.5)] },
    options: { scales: { x: {}, y: { ticks: { callback: v => fN(v) } }, y2: { ticks: { callback: v => fP(v, 0) } } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.dataset.yAxisID === 'y2' ? fP(c.raw, 2) : fN(c.raw)}` } } } } });
  else chart('mkOrg', { data: { labels: lbl, datasets: [...ORG.map(p => bar(pName(p), ds_.map(d => (G(d).org[p] && G(d).org[p].leads) || 0), COL[p], 'o')), ...tgtLine('organic')] }, plugins: [stackTotals],
    options: { layout: { padding: { top: 16 } }, scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => fN(v) } } } } });

  if (document.getElementById('mkWaRep')) chart('mkWaRep', { data: { labels: lbl, datasets: [
      bar(t('sent'), ds_.map(d => (G(d).waR ? G(d).waR.sent : null)), 'rgba(155,183,185,.6)'),
      bar(t('delivered'), ds_.map(d => (G(d).waR ? G(d).waR.delivered : null)), 'rgba(12,163,157,.7)'),
      bar(t('seen'), ds_.map(d => (G(d).waR ? G(d).waR.seen : null)), 'rgba(29,74,79,.8)'),
      line(t('repLeads'), ds_.map(d => (G(d).waR ? G(d).waR.leads : null)), '#eda737', 'y2', 2.5),
      line(t('repCpl'), ds_.map(d => (G(d).waR ? cplOf(G(d).waR.spend, G(d).waR.leads) : null)), '#b54e37', 'y3', 2, [5, 4])] },
    options: { scales: { x: { reverse: L === 'ar', grid: { display: false }, ticks: { maxTicksLimit: 14 } },
      y: { position: L === 'ar' ? 'right' : 'left', beginAtZero: true, grid: { color: 'rgba(29,74,79,.08)' }, ticks: { callback: v => fN(v) } },
      y2: { position: L === 'ar' ? 'left' : 'right', beginAtZero: true, grid: { display: false }, ticks: { callback: v => fN(v) } },
      y3: { display: false, beginAtZero: true } } } });

  {
    const names = Object.keys(RC.src).sort((a, b) => RC.src[b].leads - RC.src[a].leads), pal = ['#0ca39d', '#1d4a4f', '#eda737', '#b54e37', '#9bb7b9'];
    const rd = []; for (let d = from; d <= end; d = addD(d, 1)) rd.push(d);
    if (RC.leads) chart('mkRef', { type: 'bar', data: { labels: rd.map(cDay), datasets: names.map((nm, i) => ({ label: nm, data: rd.map(d => (RC.day[d] && RC.day[d][nm]) || 0), backgroundColor: pal[i % pal.length], stack: 'r' })) },
      options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0, callback: v => fN(v) } } } } });
  }
  chart('mkWa', { data: { labels: lbl, datasets: [
      bar(t('crmLeads'), ds_.map(d => G(d).waCrm), 'rgba(36,89,95,.8)'),
      ...tgtLine('wa'),
      line(t('cpl'), ds_.map(d => cplOf(G(d).waSpend, G(d).waCrm)), '#eda737', 'y2', 2, [5, 4]),
      line(t('spend'), ds_.map(d => G(d).waSpend), '#0ca39d', 'y3', 2)] }, plugins: [stackTotals],
    options: { layout: { padding: { top: 16 } }, scales: { x: { reverse: L === 'ar', grid: { display: false }, ticks: { maxTicksLimit: 14 } },
      y: { position: L === 'ar' ? 'right' : 'left', beginAtZero: true, grid: { color: 'rgba(29,74,79,.08)' }, ticks: { callback: v => fN(v) } },
      y2: { position: L === 'ar' ? 'left' : 'right', beginAtZero: true, grid: { display: false }, ticks: { callback: v => '$' + fN(v, 2) } },
      y3: { display: false, beginAtZero: true } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.dataset.yAxisID === 'y' ? fN(c.raw) : '$' + fN(c.raw, 2)}` } } } } });

  // leads per city (Daily sheet): Paid / Organic / WhatsApp stacked per city, or each city's total leads per day
  const cityLeads = s => s.pl + s.ol + s.wl;
  const cityOrder = Object.keys(C.sheetCity).sort((a, b) => cityLeads(C.sheetCity[b]) - cityLeads(C.sheetCity[a]));
  const CITY_COL = ['#1d4a4f', '#0ca39d', '#eda737', '#b54e37', '#24595f', '#9bb7b9', '#7a5c99', '#5d8a3a', '#c97b9a', '#4d6f8f'];
  if (ui.cityView === 'trend') chart('mkCity', { data: { labels: lbl, datasets: cityOrder.map((c, i) => line(cityName(c), ds_.map(d => { const x = G(d).sheet[c]; return x ? cityLeads(x) : null; }), CITY_COL[i % CITY_COL.length], 'y', 2)) },
    options: { scales: { x: {}, y: { beginAtZero: true, ticks: { callback: v => fN(v) } } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { mode: 'index', intersect: false, callbacks: { label: c => `${c.dataset.label}: ${fN(c.raw)}` } } } } });
  else chart('mkCity', { data: { labels: cityOrder.map(cityName), datasets: [
      bar(t('paid'), cityOrder.map(c => C.sheetCity[c].pl), '#1d4a4f', 'c'),
      bar(t('organic'), cityOrder.map(c => C.sheetCity[c].ol), '#0ca39d', 'c'),
      bar(t('wa'), cityOrder.map(c => C.sheetCity[c].wl), '#eda737', 'c')] }, plugins: [stackTotals],
    options: { layout: { padding: { top: 16 } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { callback: v => fN(v) } } },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fN(c.raw)}` } } } } });

  // driver forecast from paid spend (public/drivers.js), under the city charts
  if (window.AwonDrivers) AwonDrivers.render({ ds, to, lang: L, el: 'mkDrivers' });
  if (window.AwonHours) AwonHours.render({ ds, to, lang: L, el: 'mkHours' });
  pace.forEach((p, i) => { const c = paceCol(p.pct); chart('mkPace' + i, { data: { labels: paceDays.map(cDay), datasets: [
      { type: 'line', label: t('paceAct'), data: p.act, borderColor: c, backgroundColor: c + '22', fill: true, pointRadius: 0, borderWidth: 2, tension: .2 },
      { type: 'line', label: t('paceTgt'), data: p.tgt, borderColor: '#15373a', borderDash: [4, 3], pointRadius: 0, borderWidth: 1.2, fill: false }] },
    options: { scales: { x: { display: false }, y: { ticks: { maxTicksLimit: 3, callback: v => fN(v), font: { size: 10 } } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.dataset.label}: ${fN(x.raw)}` } } } } }); });

  $$('[data-mk]').forEach(b => b.addEventListener('click', () => { ui[b.dataset.mk] = b.dataset.v; saveUi(); render({ ds, from, to, lang, perf }); }));
}


// --- winning ads with previews (Meta, TikTok, Snapchat), loaded separately from /api/winners
const winCache = new Map(); let winToken = 0;
function winHtml(j) {
  const names = { meta: t('winMeta'), tiktok: t('winTiktok'), snapchat: t('winSnapchat') };
  return ['meta', 'tiktok', 'snapchat'].map(k => {
    const p = j.platforms && j.platforms[k];
    if (!p) return `<div class="win-col"><h3>${esc(names[k])}</h3><div class="win-msg">${esc(t('winErr'))}</div></div>`;
    const cards = p.top.map((a, i) => {
      const d = p.avgCpl && a.cpl ? (a.cpl - p.avgCpl) / p.avgCpl : null;
      const dl = d == null ? '' : `<span class="dl ${d <= 0 ? 'good' : 'bad'}">${num((d > 0 ? '▲ ' : '▼ ') + fN(Math.abs(d) * 100, 0) + '%')}</span> <span class="win-avg">${esc(t('winAvg'))} ${num(fC(p.avgCpl))}</span>`;
      const img = a.thumb ? `<img src="${esc(a.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'win-nt',textContent:this.dataset.nt}))" data-nt="${esc(t('winNoThumb'))}">` : `<div class="win-nt">${esc(t('winNoThumb'))}</div>`;
      return `<div class="win-card"><div class="win-img">${img}<span class="win-rank">${i + 1}</span></div>
        <div class="win-body"><div class="win-name" title="${esc(a.name)}">${esc(a.name || '-')}</div><div class="win-camp" title="${esc(a.campaign)}">${esc(a.campaign)}${a.ads > 1 ? ' · ' + esc(t('winMerged')(a.ads)) : ''}</div>
        <div class="win-cpl"><span>${esc(t('winCpl'))}</span><b>${num(fC(a.cpl))}</b></div><div class="win-d">${dl}</div>
        <div class="win-st"><span>${esc(t('winSpend'))} <b>${num(fC(a.spend))}</b></span><span>${esc(t('winLeads'))} <b>${num(fN(a.leads, a.leads % 1 ? 1 : 0))}</b></span></div></div></div>`;
    }).join('');
    return `<div class="win-col"><h3>${esc(names[k])} <small>${esc(t('winMin')(fC(p.minSpend)))}</small></h3>${cards || `<div class="win-msg">${esc(t('winNone'))}</div>`}</div>`;
  }).join('') + `<p class="win-note">${esc(t('winNote'))}</p>`;
}
function loadWinners(from, to) {
  const box = $('#winners'); if (!box) return;
  const key = from + '|' + to, hit = winCache.get(key);
  if (hit && Date.now() - hit.at < 25 * 60 * 1000) { box.innerHTML = winHtml(hit.j); return; }
  const tok = ++winToken;
  fetch(`/api/winners?from=${from}&to=${to}`).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))).then(j => {
    if (j.error) throw new Error(j.error);
    if (!(j.errors && j.errors.length)) winCache.set(key, { at: Date.now(), j });
    if (tok !== winToken) return; const b = $('#winners'); if (b) b.innerHTML = winHtml(j);
  }).catch(e => { if (tok !== winToken) return; const b = $('#winners'); if (b) b.innerHTML = `<div class="win-msg">${esc(t('winErr'))}: ${esc(e.message)}</div>`; });
}

window.AwonMkt = { render, _aggregate: aggregate, _insights: insights };
})();
