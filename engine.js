/* 神経局在診断アシスト — 判定エンジン
 * 所見（チェックリスト）→ 病巣候補（スコア＋根拠）→ 問診で重み付けした鑑別疾患
 *
 * 局在の考え方の主な参考:
 *  - Blumenfeld H. Neuroanatomy through Clinical Cases. 3rd ed. Sinauer; 2021.
 *  - Brazis PW, Masdeu JC, Biller J. Localization in Clinical Neurology. 8th ed. Wolters Kluwer; 2021.
 *  - Campbell WW, Barohn RJ. DeJong's The Neurologic Examination. 8th ed. Wolters Kluwer; 2019.
 * スコアは教育・整理のための経験的な重み付けであり、検証された予測モデルではない。
 */
(function (root) {
'use strict';

/* ---------------- 問診 ---------------- */
const TEMPO = [
  ['sud', '突発', '秒〜分'],
  ['acu', '急性', '時間〜数日'],
  ['sub', '亜急性', '数日〜数週'],
  ['chr', '慢性進行', '数か月〜'],
  ['rel', '再発・寛解', ''],
  ['tra', '一過性・発作性', ''],
];
const AGE = [['y', '45歳未満'], ['m', '45〜64歳'], ['o', '65歳以上']];
const CTX = [
  ['fever', '発熱'],
  ['headache', '頭痛'],
  ['pain', '頸部痛・背部痛・根性痛'],
  ['seizure', 'けいれん発作'],
  ['vertigo', '回転性めまい'],
  ['eyepain', '眼痛・眼球運動時痛'],
  ['fatig', '易疲労性・日内変動'],
  ['myalgia', '筋痛'],
  ['trauma', '頭部・脊椎の外傷'],
  ['vasc', '血管危険因子', '高血圧・糖尿病・脂質異常・喫煙'],
  ['af', '心房細動・心疾患'],
  ['anticoag', '抗凝固薬・抗血小板薬'],
  ['dm', '糖尿病'],
  ['cancer', '悪性腫瘍の既往・治療中'],
  ['wtloss', '体重減少'],
  ['immuno', '免疫抑制状態・HIV'],
  ['prinf', '先行感染', '1〜4週前の上気道炎・下痢'],
  ['alcohol', 'アルコール多飲・低栄養', '胃切除後を含む'],
  ['drug', '薬剤・毒物曝露', '抗精神病薬・化学療法・スタチン等'],
  ['preg', '妊娠・産褥'],
  ['family', '神経疾患の家族歴'],
];

/* ---------------- 診察所見 ----------------
 * [id, label, note, lat]  lat=1: 右/左/両 を選ぶ
 */
const EXAM = [
  ['cog', '意識・高次脳機能', [
    ['cons', '意識障害', 'JCS・GCSの低下'],
    ['aph_nf', '失語（非流暢・運動性）', '発話量低下・努力性・復唱障害'],
    ['aph_f', '失語（流暢・理解障害）', '錯語・理解障害'],
    ['neglect', '半側空間無視', '無視される側を選択', 1],
    ['apraxia', '失行', '観念運動性・構成障害など'],
    ['gerst', 'ゲルストマン症候群', '失算・失書・左右失認・手指失認'],
    ['cort_sens', '皮質性感覚障害', '立体覚・2点識別・書字覚の低下（要素的感覚は保たれる）', 1],
    ['frontal', '前頭葉徴候', '把握反射・脱抑制・自発性低下'],
    ['amnesia', '健忘', '近時記憶障害'],
    ['dementia', '全般的な認知機能低下'],
  ]],
  ['eye', '視覚・眼球運動', [
    ['mono_vis', '単眼の視力・視野障害', 'RAPD を含む', 1],
    ['bitemp', '両耳側半盲'],
    ['hom_hemi', '同名半盲', '欠損している視野の側', 1],
    ['hom_quad_up', '同名上1/4盲', '欠損側', 1],
    ['hom_quad_low', '同名下1/4盲', '欠損側', 1],
    ['papill', '乳頭浮腫'],
    ['cn3', '動眼神経麻痺', '眼瞼下垂・内転/上下転障害', 1],
    ['cn3_pupil', '　└ 瞳孔散大を伴う', '動眼神経麻痺に付随する場合にチェック'],
    ['cn4', '滑車神経麻痺', '内下方視の障害・頭部傾斜', 1],
    ['cn6', '外転神経麻痺', '外転障害', 1],
    ['ino', '核間性眼筋麻痺（MLF症候群）', '内転障害側を選択', 1],
    ['hgaze', '水平注視麻痺', '向けない側を選択', 1],
    ['conj_dev', '共同偏倚', '眼が向いている側を選択', 1],
    ['vgaze', '垂直注視麻痺', '上方視優位・輻輳障害'],
    ['nyst', '眼振'],
    ['horner', 'ホルネル症候群', '縮瞳・軽度眼瞼下垂', 1],
    ['ptosis_fat', '眼瞼下垂・複視の易疲労性／変動', '持続上方視で増悪など'],
  ]],
  ['cn', '顔面・下位脳神経', [
    ['face_sens', '顔面の感覚障害', '', 1],
    ['face_c', '中枢性顔面麻痺', '額のしわ寄せは保たれる', 1],
    ['face_p', '末梢性顔面麻痺', '額も麻痺', 1],
    ['hearing', '難聴', '', 1],
    ['dysarthria', '構音障害'],
    ['dysphagia', '嚥下障害・嗄声'],
    ['tongue', '舌の偏倚', '偏る側を選択', 1],
    ['tongue_atr', '舌萎縮・舌の線維束性収縮'],
  ]],
  ['mot', '運動', [
    ['hemi', '片麻痺（上下肢）', '', 1],
    ['face_arm', '　└ 顔面・上肢優位（下肢は軽い）'],
    ['mono_ue', '上肢の単麻痺', '', 1],
    ['mono_le', '下肢の単麻痺', '', 1],
    ['para', '対麻痺（両下肢）'],
    ['tetra', '四肢麻痺'],
    ['prox', '近位筋優位の筋力低下'],
    ['dist', '遠位筋優位の筋力低下'],
    ['wristdrop', '下垂手', '', 1],
    ['footdrop', '下垂足', '', 1],
    ['atrophy', '筋萎縮'],
    ['fasc', '線維束性収縮'],
    ['spastic', '痙縮'],
    ['rigid', '固縮'],
  ]],
  ['ref', '反射', [
    ['hyperref', '腱反射亢進', '', 1],
    ['hyporef', '腱反射低下・消失', '', 1],
    ['babinski', 'Babinski 徴候', '', 1],
    ['hoffmann', 'Hoffmann・Trömner 反射', '', 1],
    ['jaw', '下顎反射亢進'],
  ]],
  ['sen', '感覚', [
    ['hemi_sens_f', '半身の感覚障害（顔面を含む）', '', 1],
    ['hemi_sens_nf', '半身の感覚障害（顔面を含まない）', '頸部以下', 1],
    ['cross_sens', '交代性感覚障害', '顔面の障害側を選択（体幹・四肢は対側）', 1],
    ['bs', 'Brown-Séquard 型', '運動・深部覚障害の側を選択（温痛覚は対側）', 1],
    ['cape', '宙吊り型（ケープ状）の温痛覚低下', '触覚は保たれる'],
    ['post_col', '深部感覚障害・Romberg 陽性'],
    ['glove', '手袋靴下型の感覚障害'],
    ['saddle', 'サドル型の感覚障害'],
    ['derm', '皮膚分節（デルマトーム）に沿う感覚障害', '', 1],
    ['mononerve', '単一末梢神経の支配域の感覚障害', '', 1],
  ]],
  ['crd', '協調運動・不随意運動', [
    ['limb_atax', '四肢の運動失調', '指鼻・膝踵試験', 1],
    ['trunc_atax', '体幹失調', '座位・立位保持の障害'],
    ['scan', '断綴性・失調性構音'],
    ['rest_trem', '安静時振戦', '', 1],
    ['brady', '無動・寡動'],
    ['post_inst', '姿勢反射障害'],
    ['chorea', '舞踏運動・バリズム', '', 1],
    ['dystonia', 'ジストニア'],
    ['myoclonus', 'ミオクローヌス'],
    ['asterixis', '羽ばたき振戦'],
  ]],
  ['oth', 'その他', [
    ['meningeal', '髄膜刺激徴候', '項部硬直・Kernig・jolt accentuation'],
    ['bladder', '膀胱直腸障害'],
    ['orth', '起立性低血圧'],
    ['spine_tender', '脊椎の叩打痛'],
  ]],
];
const SLEV = [['', 'なし'], ['C', '頸部〜上肢'], ['T', '体幹（胸部）'], ['L', '腰部・下肢以下']];

const LABEL = {};
EXAM.forEach(([, , items]) => items.forEach(([id, l]) => { LABEL[id] = l.replace(/^　└ /, ''); }));
CTX.forEach(([id, l]) => { LABEL['c_' + id] = l; });

/* ---------------- 疾患 ----------------
 * t: 合致する発症様式, c: 問診項目ごとの加点, a: 年齢層の加点, red: 見逃し注意
 */
const D = {
  inf: { n: '脳梗塞', t: ['sud'], c: { vasc: 2, af: 2 }, a: { m: 1, o: 1 }, red: 1 },
  lac: { n: 'ラクナ梗塞・BAD（分枝粥腫型）', t: ['sud', 'acu'], c: { vasc: 2, dm: 1 }, a: { m: 1, o: 1 }, red: 1, note: 'BADは数日かけて進行しうる' },
  cemb: { n: '心原性脳塞栓症', t: ['sud'], c: { af: 4 }, a: { o: 1 }, red: 1 },
  ich: { n: '脳出血', t: ['sud', 'acu'], c: { vasc: 2, anticoag: 2, headache: 1 }, a: { m: 1, o: 1 }, red: 1 },
  sah: { n: 'くも膜下出血', t: ['sud'], c: { headache: 4 }, red: 1 },
  tia: { n: 'TIA', t: ['tra'], c: { vasc: 2, af: 2 }, a: { o: 1 }, red: 1 },
  dissect: { n: '椎骨・頸動脈解離', t: ['sud', 'acu'], c: { headache: 2, pain: 2, trauma: 1 }, a: { y: 2 }, red: 1, note: '後頸部痛・頭痛の先行' },
  cvt: { n: '脳静脈・静脈洞血栓症', t: ['acu', 'sub'], c: { headache: 2, preg: 3, seizure: 1, cancer: 1 }, a: { y: 1 }, red: 1 },
  pres: { n: 'PRES（可逆性後頭葉白質脳症）', t: ['acu'], c: { seizure: 2, preg: 2, headache: 1, drug: 1, immuno: 1 } },
  sdh: { n: '硬膜下血腫', t: ['sub', 'chr', 'acu'], c: { trauma: 3, anticoag: 2, alcohol: 1 }, a: { o: 2 }, red: 1 },
  glioma: { n: '原発性脳腫瘍（神経膠腫など）', t: ['sub', 'chr'], c: { seizure: 1, headache: 1 } },
  meta: { n: '転移性腫瘍', t: ['sub', 'chr'], c: { cancer: 4, wtloss: 1 }, a: { o: 1 } },
  pcnsl: { n: '中枢神経原発悪性リンパ腫', t: ['sub'], c: { immuno: 2 }, a: { o: 1 } },
  abscess: { n: '脳膿瘍', t: ['sub', 'acu'], c: { fever: 2, immuno: 2, headache: 1 }, red: 1 },
  hsv: { n: '単純ヘルペス脳炎', t: ['acu'], c: { fever: 3, seizure: 2, headache: 1 }, red: 1 },
  aie: { n: '自己免疫性脳炎', t: ['sub'], c: { seizure: 2, cancer: 1 }, a: { y: 1 } },
  pml: { n: 'PML（進行性多巣性白質脳症）', t: ['sub'], c: { immuno: 4, drug: 1 } },
  ms: { n: '多発性硬化症', t: ['sub', 'rel', 'acu'], c: { eyepain: 1 }, a: { y: 2 } },
  nmo: { n: 'NMOSD・MOGAD', t: ['sub', 'acu', 'rel'], c: { eyepain: 1 }, note: '延髄最後野（難治性吃逆・嘔吐）・視神経・長大脊髄病変' },
  adem: { n: 'ADEM', t: ['acu', 'sub'], c: { prinf: 3, fever: 1 }, a: { y: 2 } },
  degen: { n: '神経変性疾患（AD・FTLD・DLBなど）', t: ['chr'], a: { o: 2 } },
  cjd: { n: 'クロイツフェルト・ヤコブ病', t: ['sub'], a: { o: 1, m: 1 }, note: '急速進行性認知症＋ミオクローヌス' },
  bmen: { n: '細菌性髄膜炎', t: ['acu'], c: { fever: 3, headache: 2, immuno: 1 }, red: 1 },
  vmen: { n: 'ウイルス性髄膜炎', t: ['acu'], c: { fever: 2, headache: 2 }, a: { y: 1 } },
  tbmen: { n: '結核性・真菌性髄膜炎', t: ['sub'], c: { immuno: 3, fever: 2, headache: 1 }, red: 1 },
  carmen: { n: '癌性髄膜炎', t: ['sub'], c: { cancer: 4, headache: 1 } },
  metab: { n: '代謝性脳症（低血糖・電解質・肝・腎・敗血症）', t: ['acu', 'sub'], c: { dm: 2, alcohol: 1, fever: 1, drug: 1 }, red: 1, note: '血糖をまず確認' },
  wern: { n: 'ウェルニッケ脳症', t: ['acu', 'sub'], c: { alcohol: 4 }, red: 1, note: '疑えばビタミンB1を先行投与' },
  ncse: { n: '非けいれん性てんかん重積・発作後麻痺', t: ['acu', 'tra'], c: { seizure: 4 } },
  tox: { n: '薬剤性・中毒性', t: ['acu', 'sub'], c: { drug: 4, alcohol: 1 } },
  pd: { n: 'パーキンソン病', t: ['chr'], a: { m: 1, o: 1 } },
  apd: { n: '非定型パーキンソニズム（MSA・PSP・CBS・DLB）', t: ['chr'], a: { o: 1 } },
  dip: { n: '薬剤性パーキンソニズム', t: ['sub', 'chr'], c: { drug: 4 } },
  hd: { n: 'ハンチントン病など遺伝性舞踏病', t: ['chr'], c: { family: 4 } },
  nkh: { n: '非ケトン性高血糖による舞踏・バリズム', t: ['acu', 'sub'], c: { dm: 4 }, a: { o: 1 } },
  wilson: { n: 'ウィルソン病', t: ['chr', 'sub'], a: { y: 3 } },
  ods: { n: '浸透圧性脱髄症候群', t: ['acu', 'sub'], c: { alcohol: 2 }, note: '低Na血症の急速補正後' },
  listeria: { n: 'リステリア菱脳炎', t: ['acu', 'sub'], c: { fever: 2, immuno: 2 }, red: 1 },
  bbe: { n: 'Fisher症候群・Bickerstaff脳幹脳炎', t: ['acu'], c: { prinf: 4 } },
  aneur: { n: '脳動脈瘤（IC-PCなど）による圧迫', t: ['sud', 'acu'], c: { headache: 2 }, red: 1 },
  dmcn: { n: '微小血管性（糖尿病性）脳神経麻痺', t: ['acu'], c: { dm: 3, vasc: 1 }, a: { m: 1, o: 1 }, note: '瞳孔は回避されることが多い' },
  cav: { n: '海綿静脈洞・眼窩尖端病変（Tolosa-Hunt・CCF・腫瘍・感染）', t: ['acu', 'sub'], c: { headache: 2, eyepain: 2, fever: 1 }, red: 1 },
  gca: { n: '巨細胞性動脈炎', t: ['sud', 'acu'], c: { headache: 2 }, a: { o: 3 }, red: 1 },
  bell: { n: 'Bell麻痺・Ramsay Hunt症候群', t: ['acu'] },
  cpa: { n: '小脳橋角部腫瘍（聴神経鞘腫など）', t: ['chr'] },
  icp: { n: '頭蓋内圧亢進（特発性・腫瘍・静脈洞血栓）', t: ['sub', 'chr'], c: { headache: 2 } },
  pcd: { n: '傍腫瘍性小脳変性症', t: ['sub'], c: { cancer: 3, wtloss: 1 } },
  scd: { n: '脊髄小脳変性症（SCA・MSA-C）', t: ['chr'], c: { family: 3 } },
  alccb: { n: 'アルコール性小脳変性症', t: ['sub', 'chr'], c: { alcohol: 4 } },
  ccomp: { n: '転移性脊椎腫瘍による脊髄圧迫', t: ['sub', 'acu'], c: { cancer: 4, pain: 2 }, a: { o: 1 }, red: 1 },
  epabs: { n: '脊髄硬膜外膿瘍', t: ['acu', 'sub'], c: { fever: 3, pain: 2, immuno: 1, dm: 1 }, red: 1 },
  ephem: { n: '脊髄硬膜外血腫', t: ['sud', 'acu'], c: { anticoag: 3, pain: 2 }, red: 1 },
  cinf: { n: '脊髄梗塞', t: ['sud'], c: { vasc: 1, pain: 1 }, red: 1, note: '前脊髄動脈症候群（後索は保たれる）' },
  tm: { n: '横断性脊髄炎（特発性・MS・NMOSD・MOGAD）', t: ['acu', 'sub'], c: { prinf: 1 }, a: { y: 1 } },
  cspond: { n: '頸椎症性脊髄症・後縦靱帯骨化症', t: ['chr'], c: { pain: 1 }, a: { m: 1, o: 2 } },
  ctumor: { n: '脊髄腫瘍（髄膜腫・神経鞘腫・髄内腫瘍）', t: ['chr', 'sub'] },
  syrinx: { n: '脊髄空洞症', t: ['chr'], a: { y: 1 } },
  scdb12: { n: '亜急性連合性脊髄変性症（B12・銅欠乏）', t: ['sub', 'chr'], c: { alcohol: 3, drug: 1 }, note: '胃切除後・亜酸化窒素' },
  davf: { n: '脊髄硬膜動静脈瘻', t: ['sub', 'chr'], a: { m: 1, o: 1 } },
  ctrauma: { n: '外傷性脊髄損傷（中心性頸髄損傷など）', t: ['sud'], c: { trauma: 5 }, red: 1 },
  ham: { n: 'HTLV-1関連脊髄症（HAM）', t: ['chr'] },
  hsp: { n: '遺伝性痙性対麻痺', t: ['chr'], c: { family: 4 } },
  disc: { n: '椎間板ヘルニア・脊柱管狭窄症', t: ['acu', 'sub', 'chr'], c: { pain: 3 } },
  cauda: { n: '馬尾症候群（巨大ヘルニア・腫瘍）', t: ['acu', 'sub'], c: { pain: 2, cancer: 1 }, red: 1 },
  hz: { n: '帯状疱疹（神経根炎）', t: ['acu'], c: { pain: 2, immuno: 1 }, a: { o: 1 } },
  dlrpn: { n: '糖尿病性腰仙部神経根神経叢ニューロパチー', t: ['sub'], c: { dm: 3, pain: 2, wtloss: 1 } },
  als: { n: '筋萎縮性側索硬化症（ALS）', t: ['chr'], c: { family: 1 }, a: { m: 1, o: 1 } },
  sbma: { n: '球脊髄性筋萎縮症・脊髄性筋萎縮症', t: ['chr'], c: { family: 2 } },
  mmn: { n: '多巣性運動ニューロパチー', t: ['chr'] },
  gbs: { n: 'ギラン・バレー症候群', t: ['acu'], c: { prinf: 4 }, red: 1, note: '呼吸筋麻痺・自律神経障害に注意' },
  cidp: { n: 'CIDP', t: ['chr', 'sub', 'rel'] },
  dpn: { n: '糖尿病性多発ニューロパチー', t: ['chr'], c: { dm: 4 }, a: { o: 1 } },
  alcpn: { n: 'アルコール性・栄養障害性ニューロパチー（B1・B12欠乏）', t: ['sub', 'chr'], c: { alcohol: 4 } },
  drugpn: { n: '薬剤性ニューロパチー（化学療法など）', t: ['sub', 'chr'], c: { drug: 4, cancer: 1 } },
  parapn: { n: '傍腫瘍性・パラプロテイン血症性ニューロパチー', t: ['sub', 'chr'], c: { cancer: 3, wtloss: 2 } },
  herpn: { n: '遺伝性ニューロパチー（CMT・ATTR）', t: ['chr'], c: { family: 4 } },
  vaspn: { n: '血管炎性ニューロパチー', t: ['sub', 'acu'], c: { pain: 2, wtloss: 2, fever: 2 }, red: 1 },
  entrap: { n: '圧迫・絞扼性ニューロパチー（橈骨・腓骨神経麻痺、手根管症候群）', t: ['acu', 'chr'], c: { alcohol: 1, trauma: 1 } },
  hnpp: { n: 'HNPP（遺伝性圧脆弱性ニューロパチー）', t: ['acu', 'rel'], c: { family: 3 } },
  mg: { n: '重症筋無力症', t: ['sub', 'chr', 'rel'], c: { fatig: 4 }, red: 1, note: '球症状・呼吸不全（クリーゼ）に注意' },
  lems: { n: 'ランバート・イートン筋無力症候群', t: ['sub', 'chr'], c: { cancer: 3, fatig: 1 } },
  botul: { n: 'ボツリヌス症', t: ['acu'], red: 1 },
  im: { n: '炎症性筋疾患（PM・DM・IMNM）', t: ['sub'], c: { myalgia: 2, drug: 1, cancer: 1 } },
  drugmy: { n: '薬剤性・内分泌性ミオパチー（ステロイド・スタチン・甲状腺）', t: ['sub', 'chr'], c: { drug: 3 } },
  pp: { n: '周期性四肢麻痺（低K血症など）', t: ['tra', 'acu'], a: { y: 1 } },
  md: { n: '筋ジストロフィー・遺伝性ミオパチー', t: ['chr'], c: { family: 3 }, a: { y: 1 } },
  ibm: { n: '封入体筋炎', t: ['chr'], a: { o: 2 } },
  rhabdo: { n: '横紋筋融解症', t: ['acu'], c: { myalgia: 2, drug: 1, alcohol: 1, trauma: 1 } },
  on: { n: '視神経炎（MS・NMOSD・MOGAD）', t: ['acu', 'sub'], c: { eyepain: 4 }, a: { y: 2 } },
  aion: { n: '虚血性視神経症（NAION・動脈炎性）', t: ['sud', 'acu'], c: { vasc: 1, headache: 1 }, a: { o: 2 }, red: 1 },
  crao: { n: '網膜中心動脈閉塞などの眼科疾患', t: ['sud'], c: { vasc: 1, af: 1 }, red: 1 },
  compon: { n: '圧迫性視神経症（腫瘍・甲状腺眼症）', t: ['chr'] },
  lhon: { n: 'Leber遺伝性視神経症', t: ['sub'], c: { family: 3 }, a: { y: 2 } },
  pit: { n: '下垂体腺腫・頭蓋咽頭腫・鞍結節髄膜腫', t: ['chr'] },
  pitapo: { n: '下垂体卒中', t: ['sud'], c: { headache: 3 }, red: 1 },
};

/* ---------------- helpers ---------------- */
const SIDE = { R: '右', L: '左', B: '両側' };
const opp = s => (s === 'R' ? 'L' : s === 'L' ? 'R' : s);
const COG = ['aph_nf', 'aph_f', 'neglect', 'apraxia', 'gerst', 'cort_sens', 'frontal'];
const BRAINSTEM_CN = ['cn3', 'cn4', 'cn6', 'ino', 'hgaze', 'face_p', 'cross_sens', 'tongue', 'horner', 'vgaze'];
const SENS = ['hemi_sens_f', 'hemi_sens_nf', 'cross_sens', 'bs', 'cape', 'post_col', 'glove', 'saddle', 'derm', 'mononerve', 'cort_sens', 'face_sens'];
const LONG = ['hemi', 'mono_ue', 'mono_le', 'para', 'tetra', 'hyperref', 'babinski', 'hoffmann', 'hemi_sens_f', 'hemi_sens_nf', 'bs', 'cross_sens'];

/* 局在の評価：各病巣ごとに score・根拠・反する所見・側 を返す */
function localize(S) {
  const v = id => S[id] || null;
  const h = id => !!S[id];
  const any = ids => ids.some(h);
  const cnt = ids => ids.filter(h).length;
  const slev = S.slev || '';
  const umn = any(['hyperref', 'babinski', 'hoffmann', 'spastic', 'jaw']);
  const lmn = any(['atrophy', 'fasc', 'hyporef', 'tongue_atr']);
  const sensAny = any(SENS) || !!slev;
  const cog = COG.filter(h);
  const bsCN = BRAINSTEM_CN.filter(h);
  const bodySide = v('hemi') || v('hemi_sens_nf') || v('babinski') || v('mono_ue') || v('mono_le');
  const lateralBody = bodySide === 'R' || bodySide === 'L';
  const crossedWith = id => { const s = v(id); return (s === 'R' || s === 'L') && lateralBody && bodySide === opp(s); };
  const ctx = k => !!S['c_' + k];

  const out = [];
  const L = (key, name, group, fn) => {
    const r = { key, name, group, score: 0, why: [], neg: [], side: null, sub: [] };
    const add = (p, t) => { r.score += p; if (t) (p >= 0 ? r.why : r.neg).push(t); };
    fn(r, add);
    if (r.score > 0 && (r.why.length)) out.push(r);
  };
  const hemis = votes => {
    const s = [...new Set(votes.filter(x => x === 'R' || x === 'L' || x === 'B'))];
    return s.length === 0 ? null : s.length === 1 ? s[0] : 'B';
  };

  /* ===== テント上 ===== */
  L('cortex', '大脳皮質（皮質・皮質下白質）', 'sup', (r, add) => {
    const votes = [];
    if (h('aph_nf')) { add(3, '非流暢性失語 → 優位半球（通常左）前頭葉・Broca野周辺'); votes.push('L'); r.sub.push('前頭葉'); }
    if (h('aph_f')) { add(3, '流暢性失語 → 優位半球（通常左）側頭葉・Wernicke野周辺'); votes.push('L'); r.sub.push('側頭葉'); }
    if (h('neglect')) { add(3, `${SIDE[v('neglect')]}半側空間無視 → 対側（通常右）頭頂葉`); votes.push(opp(v('neglect'))); r.sub.push('頭頂葉'); }
    if (h('gerst')) { add(3, 'ゲルストマン症候群 → 優位半球の角回'); votes.push('L'); r.sub.push('頭頂葉'); }
    if (h('cort_sens')) { add(3, '皮質性感覚障害 → 対側頭頂葉'); votes.push(opp(v('cort_sens'))); r.sub.push('頭頂葉'); }
    if (h('apraxia')) add(2, '失行 → 優位半球頭頂葉・前頭葉');
    if (h('frontal')) { add(2, '前頭葉徴候'); r.sub.push('前頭葉'); }
    if (h('hom_quad_up')) { add(1, '同名上1/4盲 → 対側側頭葉（Meyerループ）'); votes.push(opp(v('hom_quad_up'))); r.sub.push('側頭葉'); }
    if (h('hom_quad_low')) { add(1, '同名下1/4盲 → 対側頭頂葉'); votes.push(opp(v('hom_quad_low'))); r.sub.push('頭頂葉'); }
    if (h('hom_hemi') && cog.length) { add(1, '同名半盲を伴う'); votes.push(opp(v('hom_hemi'))); }
    if (h('amnesia') && !h('vgaze')) { add(1, '健忘 → 内側側頭葉（海馬）も'); r.sub.push('側頭葉内側'); }
    if (h('hemi') && h('face_arm')) { add(2, '顔面・上肢優位の片麻痺 → 対側中心前回（中大脳動脈領域）'); votes.push(opp(v('hemi'))); }
    if (h('conj_dev') && lateralBody && v('conj_dev') === opp(bodySide)) { add(2, '片麻痺と反対側（病巣側）を向く共同偏倚 → テント上（前頭眼野）'); votes.push(v('conj_dev')); }
    if (r.score > 0 && ctx('seizure')) add(1, 'けいれん発作 → 皮質病変を示唆');
    if (r.score > 0 && h('hemi')) votes.push(opp(v('hemi')));
    if (r.score > 0) {
      const cn = ['cn3', 'cn6', 'face_p', 'cross_sens', 'ino'].filter(h);
      if (cn.length) add(-2, `脳幹性の脳神経徴候（${cn.map(x => LABEL[x]).join('・')}）は皮質では説明しにくい`);
      if (any(['fasc', 'atrophy'])) add(-1, '下位運動ニューロン徴候は皮質では説明できない');
      if (slev) add(-2, '感覚レベルは脊髄を示唆');
    }
    r.side = hemis(votes);
    r.sub = [...new Set(r.sub)];
    const terr = [];
    if (h('face_arm') || h('aph_nf') || h('aph_f') || h('neglect')) terr.push('中大脳動脈（MCA）');
    if (h('mono_le') && h('frontal')) terr.push('前大脳動脈（ACA）：下肢優位＋前頭葉徴候');
    if (h('hom_hemi') && (h('amnesia') || h('cort_sens'))) terr.push('後大脳動脈（PCA）');
    if (terr.length) r.sub.push('血管支配：' + terr.join('／'));
    r.ddx = ['inf', 'cemb', 'ich', 'tia', 'glioma', 'meta', 'sdh', 'hsv', 'aie', 'abscess', 'ncse', 'pres', 'cvt', 'ms', 'adem', 'pml', 'degen'];
  });

  L('capsule', '皮質下深部（放線冠・内包）', 'sup', (r, add) => {
    if (!h('hemi') && !(h('face_c') && h('mono_ue'))) return;
    const hs = v('hemi') || v('mono_ue');
    add(2, '片麻痺');
    if (h('face_c') && v('face_c') === hs) add(2, '同側の中枢性顔面麻痺を伴う（顔面・上肢・下肢が同程度なら内包を示唆）');
    if (h('face_arm')) add(-1, '顔面・上肢優位は皮質（MCA領域）寄り');
    if (cog.length === 0) add(1, '皮質徴候（失語・無視など）なし');
    if (h('hemi_sens_f') && v('hemi_sens_f') === hs) add(1, '同側の半身感覚障害（感覚運動卒中：内包〜視床）');
    if (h('limb_atax') && v('limb_atax') === hs) add(1, '同側の運動失調（失調性不全片麻痺）');
    if (h('dysarthria')) add(1, '構音障害（構音障害・手不器用症候群）');
    if (cog.length) add(-2 * Math.min(cog.length, 2), '皮質徴候あり');
    if (bsCN.length && lateralBody && bsCN.some(crossedWith)) add(-2, '交代性の脳神経障害は脳幹を示唆');
    if (any(['fasc', 'atrophy'])) add(-1, '下位運動ニューロン徴候');
    r.side = opp(hs);
    r.sub.push('レンズ核線条体動脈・前脈絡叢動脈領域');
    r.ddx = ['lac', 'ich', 'inf', 'tia', 'ms', 'meta', 'glioma', 'pcnsl'];
  });

  L('thal', '視床', 'sup', (r, add) => {
    let hit = false;
    if (h('hemi_sens_f')) {
      hit = true;
      add(3, '顔面を含む半身感覚障害 → 対側視床（VPL/VPM）〜内包後脚');
      if (!h('hemi')) add(1, '運動麻痺を伴わない（純粋感覚卒中）');
      if (cog.length === 0) add(1, '皮質徴候なし');
      if (h('limb_atax') && v('limb_atax') === v('hemi_sens_f')) add(1, '同側の運動失調（視床性失調）');
      r.side = opp(v('hemi_sens_f'));
    }
    if (h('vgaze') && (h('amnesia') || h('cons'))) {
      hit = true;
      add(3, '垂直注視麻痺＋健忘／意識障害 → 両側視床傍正中部（Percheron動脈）〜中脳');
      r.side = r.side || 'B';
    } else if (h('amnesia') && hit) add(1, '健忘');
    if (!hit) r.score = 0;
    if (cog.length) add(-1, '皮質徴候あり');
    r.ddx = ['lac', 'ich', 'inf', 'cvt', 'glioma', 'pcnsl', 'wern', 'ms'];
  });

  L('bg', '大脳基底核・錐体外路系', 'sup', (r, add) => {
    const pk = cnt(['rest_trem', 'brady', 'rigid', 'post_inst']);
    if (h('brady') && (h('rest_trem') || h('rigid'))) { add(5, 'パーキンソニズム（無動＋振戦／固縮）→ 黒質線条体系'); if (h('rest_trem') && h('rigid')) add(1, '振戦・固縮をともに認める'); }
    else if (pk) add(pk + 1, 'パーキンソニズムの要素');
    if (h('post_inst') && pk >= 2) add(1, '姿勢反射障害');
    if (h('rest_trem') && v('rest_trem') !== 'B') r.sub.push(`${SIDE[v('rest_trem')]}優位 → 対側黒質線条体`);
    if (h('chorea')) { add(3, `${SIDE[v('chorea')]}の舞踏運動・バリズム → 対側線条体・視床下核`); if (v('chorea') !== 'B') r.side = opp(v('chorea')); else r.side = 'B'; }
    if (h('dystonia')) add(2, 'ジストニア → 被殻・淡蒼球など');
    if (!r.side && pk) r.side = v('rest_trem') && v('rest_trem') !== 'B' ? opp(v('rest_trem')) : 'B';
    r.ddx = h('chorea') ? ['nkh', 'inf', 'ich', 'hd', 'tox', 'wilson', 'aie'] : ['pd', 'apd', 'dip', 'inf', 'wilson', 'tox', 'hd'];
  });

  /* ===== 脳幹・小脳 ===== */
  L('mid', '中脳', 'post', (r, add) => {
    if (h('cn3')) { add(3, `${SIDE[v('cn3')]}動眼神経麻痺`); r.side = v('cn3'); }
    if (h('cn3') && v('cn3') === 'B') add(1, '両側 → 中脳の動眼神経核');
    if (h('vgaze')) { add(3, '垂直注視麻痺 → 中脳背側（視蓋前域・riMLF）'); r.side = r.side || 'B'; }
    if (h('cn4')) { add(2, '滑車神経麻痺'); r.side = r.side || v('cn4'); }
    if (crossedWith('cn3')) add(3, '動眼神経麻痺＋対側片麻痺 → Weber症候群（大脳脚）');
    const cs = v('cn3');
    if (h('cn3') && ((h('limb_atax') && v('limb_atax') === opp(cs)) || (h('chorea') && v('chorea') === opp(cs)) || (h('rest_trem') && v('rest_trem') === opp(cs)))) add(3, '動眼神経麻痺＋対側の失調・不随意運動 → Claude／Benedikt症候群（赤核）');
    if (h('vgaze') && h('cons')) add(1, '意識障害（中脳網様体）');
    if (h('cn3') && !any(LONG) && !h('vgaze') && cnt(['cn4', 'cn6']) === 0) add(-1, '単独の動眼神経麻痺はまず脳幹外（くも膜下腔・海綿静脈洞）病変を考える');
    if ((h('ptosis_fat') || ctx('fatig')) && !any(LONG)) add(-2, '易疲労性あり → 神経筋接合部を優先');
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['inf', 'ich', 'ms', 'wern', 'bbe', 'glioma', 'meta', 'listeria', 'pcnsl'];
  });

  L('pons', '橋', 'post', (r, add) => {
    const other = cnt(['cn6', 'ino', 'hgaze', 'face_sens', 'hearing']) + (any(LONG) ? 1 : 0);
    if (h('cn6')) { add(3, `${SIDE[v('cn6')]}外転神経麻痺`); r.side = v('cn6'); }
    if (h('face_p')) { add(1, `${SIDE[v('face_p')]}末梢性顔面麻痺`); if (other) add(2, '他の脳幹徴候を伴う末梢性顔面麻痺 → 橋の顔面神経核・束'); r.side = r.side || v('face_p'); }
    if (h('ino')) { add(4, `核間性眼筋麻痺 → ${SIDE[v('ino')]}の内側縦束（MLF）`); r.side = r.side || v('ino'); }
    if (h('hgaze')) { add(3, `${SIDE[v('hgaze')]}への水平注視麻痺 → 同側PPRF・外転神経核`); r.side = r.side || v('hgaze'); }
    if (h('ino') && h('hgaze') && v('ino') === v('hgaze')) add(2, 'one-and-a-half症候群');
    if (crossedWith('cn6') || crossedWith('face_p')) add(3, '外転・顔面神経麻痺＋対側片麻痺 → Millard-Gubler／Foville症候群');
    if (h('face_sens') && r.score > 0) add(1, '顔面感覚障害（三叉神経）');
    if (h('hearing') && r.score > 0) add(1, '難聴 → 前下小脳動脈（AICA）領域');
    if (h('hemi') && h('limb_atax') && v('hemi') === v('limb_atax')) add(1, '失調性不全片麻痺（橋底部でも生じる）');
    if (h('tetra') && h('vgaze') === false && h('hgaze') && v('hgaze') === 'B') add(2, '四肢麻痺＋水平注視麻痺 → 橋底部（閉じ込め症候群）');
    if ((h('ptosis_fat') || ctx('fatig')) && !any(LONG) && !h('ino')) add(-2, '易疲労性あり → 神経筋接合部を優先');
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['lac', 'inf', 'ich', 'ms', 'ods', 'listeria', 'bbe', 'glioma', 'meta'];
  });

  L('med', '延髄', 'post', (r, add) => {
    if (h('cross_sens')) { add(4, `交代性感覚障害（${SIDE[v('cross_sens')]}顔面・対側頸部以下）→ ${SIDE[v('cross_sens')]}延髄外側（Wallenberg症候群）`); r.side = v('cross_sens'); }
    if (h('horner') && r.score > 0) add(2, `${SIDE[v('horner')]}ホルネル症候群（下行交感神経路）`);
    else if (h('horner') && (h('dysphagia') || h('limb_atax'))) { add(2, 'ホルネル症候群'); r.side = r.side || v('horner'); }
    if (h('dysphagia')) add(2, '嚥下障害・嗄声 → 疑核（延髄）');
    if ((h('nyst') || ctx('vertigo')) && r.score > 0) add(1, 'めまい・眼振 → 前庭神経核');
    if (h('limb_atax') && r.score > 0 && (!r.side || v('limb_atax') === r.side)) add(1, '同側の運動失調（下小脳脚）');
    if (h('tongue')) {
      if (crossedWith('tongue')) { add(4, `舌の偏倚側と対側の片麻痺 → ${SIDE[v('tongue')]}延髄内側（Dejerine症候群）`); r.side = v('tongue'); }
      else if (h('tongue_atr')) add(2, '舌萎縮を伴う舌偏倚 → 舌下神経（核・末梢）');
    }
    if (h('dysphagia') && h('dysarthria') && h('tongue_atr')) { add(2, '球麻痺（構音・嚥下障害＋舌萎縮）→ 延髄運動核'); r.side = r.side || 'B'; }
    if (!r.side && r.score > 0) r.side = 'B';
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['inf', 'dissect', 'ms', 'nmo', 'listeria', 'als', 'glioma', 'meta', 'bbe'];
  });

  L('cb', '小脳', 'post', (r, add) => {
    if (h('limb_atax')) { add(3, `${SIDE[v('limb_atax')]}四肢の運動失調 → 同側小脳半球`); r.side = v('limb_atax'); }
    if (h('trunc_atax')) { add(2, '体幹失調 → 小脳虫部'); r.side = r.side || 'B'; r.sub.push('虫部'); }
    if (r.score === 0) return;
    if (h('scan')) add(1, '失調性構音');
    if (h('nyst')) add(1, '眼振');
    if (ctx('vertigo')) add(1, '回転性めまい');
    if (h('hemi') && h('limb_atax') && v('hemi') === v('limb_atax')) add(-1, '同側に片麻痺あり（失調性不全片麻痺：内包・橋も）');
    if (h('post_col')) add(-2, '深部覚障害・Romberg陽性 → 感覚性失調も考慮');
    if (h('cross_sens') || h('horner')) r.neg.push('交代性感覚障害・ホルネルを伴えば延髄外側（＋小脳）の後下小脳動脈（PICA）領域');
    r.ddx = ['inf', 'ich', 'alccb', 'tox', 'pcd', 'scd', 'ms', 'meta', 'wern', 'bbe', 'glioma'];
  });

  /* ===== 脊髄 ===== */
  const noBrain = () => cog.length === 0 && !any(['face_c', 'face_p', 'hemi_sens_f', 'cn3', 'cn6', 'ino', 'hgaze', 'cross_sens', 'face_sens', 'jaw']);
  L('cordc', '頸髄', 'cord', (r, add) => {
    if (slev === 'C') add(4, '頸部〜上肢に及ぶ感覚レベル');
    if (h('cape')) add(4, '宙吊り型の解離性感覚障害 → 頸髄中心灰白質（前交連）');
    if (h('tetra')) { add(2, '四肢麻痺'); if (umn) add(1, '錐体路徴候を伴う'); }
    if (h('bs') && slev !== 'T' && slev !== 'L') { add(3, `Brown-Séquard型（${SIDE[v('bs')]}側の半切）`); r.side = v('bs'); }
    if (h('hemi') && umn && noBrain()) add(1, '顔面を含まない片麻痺 → 上位頸髄も考慮');
    if (h('hoffmann') && r.score > 0) add(1, 'Hoffmann反射陽性（C5–6より上位）');
    if (h('post_col') && r.score > 0) add(1, '後索障害');
    if (h('bladder') && r.score > 0) add(1, '膀胱直腸障害');
    if (h('spine_tender') && r.score > 0) add(1, '脊椎の叩打痛');
    if (r.score > 0 && !noBrain()) add(-3, '顔面・脳神経・皮質の徴候は脊髄では説明できない');
    r.side = r.side || (r.score > 0 ? 'B' : null);
    r.ddx = ['cspond', 'ctrauma', 'tm', 'nmo', 'ms', 'ccomp', 'epabs', 'ephem', 'cinf', 'ctumor', 'syrinx', 'scdb12', 'ham'];
  });

  L('cordt', '胸髄', 'cord', (r, add) => {
    if (slev === 'T') add(4, '体幹に感覚レベル');
    if (h('para')) { add(umn ? 3 : 1, umn ? '痙性対麻痺（錐体路徴候あり）' : '対麻痺'); }
    if (h('bs') && slev === 'T') { add(2, `Brown-Séquard型（${SIDE[v('bs')]}側）`); r.side = v('bs'); }
    else if (h('bs') && !h('tetra') && !h('mono_ue') && slev !== 'C') { add(2, `Brown-Séquard型（${SIDE[v('bs')]}側）`); r.side = v('bs'); }
    if (h('bladder') && r.score > 0) add(1, '膀胱直腸障害');
    if (h('post_col') && r.score > 0) add(1, '後索障害');
    if (h('spine_tender') && r.score > 0) add(1, '脊椎の叩打痛');
    if (r.score > 0 && any(['tetra', 'mono_ue', 'hoffmann'])) add(-2, '上肢の障害があれば頸髄を考える');
    if (r.score > 0 && !noBrain()) add(-3, '顔面・脳神経・皮質の徴候は脊髄では説明できない');
    if (h('para') && umn && !slev) r.neg.push('感覚レベルのない痙性対麻痺は両側傍矢状部（ACA領域・髄膜腫）も鑑別');
    r.side = r.side || (r.score > 0 ? 'B' : null);
    r.ddx = ['ccomp', 'tm', 'nmo', 'ms', 'epabs', 'ephem', 'cinf', 'davf', 'ctumor', 'scdb12', 'ham', 'hsp'];
  });

  L('cauda', '脊髄円錐・馬尾', 'cord', (r, add) => {
    if (h('saddle')) add(4, 'サドル型感覚障害');
    if (h('bladder') && (h('saddle') || h('para'))) add(2, '膀胱直腸障害');
    if (h('para') && h('hyporef')) add(2, '腱反射低下を伴う弛緩性対麻痺 → 馬尾');
    if (slev === 'L') add(2, '腰部以下の感覚障害');
    if (r.score > 0 && ctx('pain')) add(1, '腰痛・根性痛');
    if (r.score > 0 && h('babinski')) r.neg.push('Babinski陽性なら円錐（上位運動ニューロン混在）または上位病変');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = ['cauda', 'disc', 'ccomp', 'epabs', 'ephem', 'davf', 'ctumor', 'carmen', 'gbs'];
  });

  /* ===== 末梢 ===== */
  L('root', '神経根', 'pns', (r, add) => {
    if (h('derm')) { add(4, '皮膚分節に沿う感覚障害'); r.side = v('derm'); }
    if ((h('mono_ue') || h('mono_le')) && h('hyporef')) { add(1, '単肢の筋力低下＋腱反射低下'); r.side = r.side || v('mono_ue') || v('mono_le'); }
    if (r.score > 0 && ctx('pain')) add(1, '根性痛');
    if (r.score > 0 && (h('wristdrop') || h('footdrop'))) add(1, '下垂手・下垂足はC7・L5根症でも生じる');
    if (r.score > 0 && umn) add(-1, '錐体路徴候 → 脊髄症の合併を考慮');
    r.ddx = ['disc', 'cspond', 'hz', 'dlrpn', 'ctumor', 'carmen', 'meta'];
  });

  L('mnd', '運動ニューロン（前角細胞＋錐体路）', 'pns', (r, add) => {
    const l = any(['fasc', 'atrophy', 'tongue_atr']);
    if (h('fasc')) add(3, '線維束性収縮');
    if (h('tongue_atr')) add(2, '舌萎縮・線維束性収縮');
    if (h('atrophy')) add(1, '筋萎縮');
    if (l && umn) add(3, '上位＋下位運動ニューロン徴候が併存');
    if (r.score > 0 && !sensAny) add(1, '感覚障害なし');
    if (r.score > 0 && sensAny) add(-2, '感覚障害あり（ALSでは目立たない）');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = ['als', 'cspond', 'sbma', 'mmn', 'ctumor'];
    if (any(['tongue_atr', 'dysphagia', 'dysarthria', 'jaw'])) r.extra = { als: [3, '球症状・下顎反射（頸椎症では生じない）'], cspond: [-3, '球症状は頸椎症で説明できない'] };
  });

  L('poly', '末梢神経（多発ニューロパチー）', 'pns', (r, add) => {
    if (h('glove')) add(4, '手袋靴下型の感覚障害 → 長さ依存性');
    if (h('dist')) add(2, '遠位筋優位の筋力低下');
    if (h('hyporef') && v('hyporef') === 'B') add(2, '両側性の腱反射低下・消失');
    if (h('tetra') && h('hyporef')) add(2, '腱反射消失を伴う四肢麻痺（GBSパターン）');
    if (h('post_col') && r.score > 0) add(1, '感覚性失調（大径線維）');
    if (h('orth') && r.score > 0) add(1, '自律神経障害');
    if (h('atrophy') && h('dist')) add(1, '遠位筋萎縮');
    if (r.score > 0 && any(['babinski', 'hyperref'])) add(-2, '錐体路徴候 → 脊髄（亜急性連合性変性症など）の合併を考慮');
    if (r.score > 0 && slev) add(-2, '感覚レベルは脊髄を示唆');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = ['gbs', 'cidp', 'dpn', 'alcpn', 'drugpn', 'parapn', 'vaspn', 'herpn', 'scdb12'];
  });

  L('mono', '末梢神経（単神経障害・多発単神経炎）', 'pns', (r, add) => {
    const items = ['mononerve', 'wristdrop', 'footdrop'].filter(h);
    if (h('mononerve')) add(3, '単一末梢神経の支配域の感覚障害');
    if (h('wristdrop')) add(2, '下垂手 → 橈骨神経（C7根・中心前回の手指領域も鑑別）');
    if (h('footdrop')) add(2, '下垂足 → 腓骨神経（L5根も鑑別）');
    const sides = new Set(items.map(v));
    if (items.length >= 2 && (sides.size > 1 || sides.has('B'))) add(2, '複数の神経・両側 → 多発単神経炎');
    if (r.score > 0 && umn) add(-2, '錐体路徴候あり');
    r.side = items.length ? (sides.size === 1 ? [...sides][0] : 'B') : null;
    r.ddx = ['entrap', 'vaspn', 'dpn', 'hnpp', 'mmn', 'dlrpn', 'disc'];
  });

  L('cranial', '脳神経（脳幹外：くも膜下腔・海綿静脈洞・眼窩）', 'pns', (r, add) => {
    const cns = ['cn3', 'cn4', 'cn6', 'face_p', 'face_sens', 'hearing'].filter(h);
    if (!cns.length) return;
    const isolated = !any(LONG) && cog.length === 0 && !any(['ino', 'hgaze', 'vgaze', 'cross_sens']);
    if (isolated) add(3, '長経路徴候を伴わない脳神経麻痺');
    else add(1, '脳神経麻痺');
    if (h('cn3') && h('cn3_pupil')) add(2, '瞳孔散大を伴う動眼神経麻痺 → 動脈瘤（IC-PC）による圧迫をまず除外');
    else if (h('cn3')) r.sub.push('瞳孔回避の動眼神経麻痺は微小血管性が多い（ただし不全麻痺では瞳孔も要再評価）');
    const s3 = v('cn3') || v('cn6') || v('cn4');
    if (cnt(['cn3', 'cn4', 'cn6']) >= 2 && s3 !== 'B' && ['cn3', 'cn4', 'cn6', 'face_sens'].filter(h).every(x => v(x) === s3)) add(3, '同側の複数眼運動神経（±三叉神経第1枝）→ 海綿静脈洞・上眼窩裂・眼窩尖端');
    if (h('face_p') && h('hearing') && v('face_p') === v('hearing')) add(3, '同側の顔面神経麻痺＋難聴 → 小脳橋角部・内耳道');
    if (h('cn6') && v('cn6') === 'B' && h('papill')) add(2, '両側外転神経麻痺＋乳頭浮腫 → 頭蓋内圧亢進（偽局在徴候）');
    if (cns.length >= 2 && cns.some(x => v(x) === 'B')) add(1, '両側・多発の脳神経障害 → 髄膜（癌性・感染性）、GBS亜型、サルコイドーシスも');
    if (h('ptosis_fat') || ctx('fatig')) r.neg.push('易疲労性があれば重症筋無力症（瞳孔は正常）');
    if (!isolated) add(-2, '長経路徴候・脳幹徴候を伴う → 脳幹内病変を優先');
    r.side = cns.length ? ([...new Set(cns.map(v))].length === 1 ? v(cns[0]) : 'B') : null;
    const dd = [];
    if (h('cn3')) dd.push(h('cn3_pupil') ? 'aneur' : 'dmcn', h('cn3_pupil') ? 'dmcn' : 'aneur');
    if (cnt(['cn3', 'cn4', 'cn6']) >= 2) dd.push('cav');
    if (h('face_p')) dd.push('bell');
    if (h('hearing')) dd.push('cpa');
    if (h('cn6')) dd.push('dmcn', 'icp');
    dd.push('bbe', 'mg', 'cav', 'carmen', 'gca', 'meta');
    r.ddx = [...new Set(dd)];
    r.extra = h('cn3') && h('cn3_pupil') ? { aneur: [4, '瞳孔散大'] } : null;
  });

  L('nmj', '神経筋接合部', 'pns', (r, add) => {
    if (h('ptosis_fat')) add(4, '眼瞼下垂・複視の易疲労性／変動');
    if (ctx('fatig')) add(3, '易疲労性・日内変動（問診）');
    if (r.score === 0) return;
    if (any(['cn3', 'cn4', 'cn6']) && !h('cn3_pupil')) add(1, '瞳孔正常の眼球運動障害（神経支配に一致しないことも多い）');
    if (h('prox')) add(1, '近位筋優位の筋力低下');
    if (h('dysarthria') || h('dysphagia')) add(1, '球症状');
    if (sensAny) add(-2, '感覚障害あり');
    if (h('cn3_pupil')) add(-2, '瞳孔異常は神経筋接合部では説明しにくい');
    if (umn) add(-1, '錐体路徴候あり');
    if (h('hyporef') && h('orth')) r.sub.push('腱反射低下＋自律神経障害ならLEMS');
    r.side = 'B';
    r.ddx = ['mg', 'lems', 'botul', 'tox'];
  });

  L('muscle', '筋', 'pns', (r, add) => {
    if (h('prox')) add(3, '近位筋優位の筋力低下');
    if (r.score === 0) return;
    if (ctx('myalgia')) add(1, '筋痛');
    if (!sensAny && !umn) add(1, '感覚障害・錐体路徴候なし');
    if (h('fasc')) add(-2, '線維束性収縮は神経原性を示唆');
    if (sensAny) add(-2, '感覚障害あり');
    if (h('ptosis_fat') || ctx('fatig')) r.neg.push('易疲労性があれば神経筋接合部も');
    r.side = 'B';
    r.ddx = ['im', 'drugmy', 'pp', 'rhabdo', 'md', 'ibm'];
  });

  /* ===== 視覚路 ===== */
  L('on', '視神経・網膜', 'opt', (r, add) => {
    if (h('mono_vis')) { add(4, `${SIDE[v('mono_vis')]}眼の視力・視野障害（視交叉より前）`); r.side = v('mono_vis'); }
    if (r.score > 0 && ctx('eyepain')) add(1, '眼球運動時痛 → 視神経炎');
    if (r.score > 0 && h('papill')) r.sub.push('乳頭浮腫：両側なら頭蓋内圧亢進、片側なら前部視神経症');
    r.ddx = ['on', 'aion', 'crao', 'gca', 'compon', 'nmo', 'lhon'];
  });
  L('chiasm', '視交叉', 'opt', (r, add) => {
    if (h('bitemp')) { add(5, '両耳側半盲 → 視交叉'); r.side = 'B'; }
    r.ddx = ['pit', 'pitapo', 'aneur', 'on', 'meta'];
  });
  L('retro', '視交叉より後方（視索〜後頭葉）', 'opt', (r, add) => {
    const s = v('hom_hemi') || v('hom_quad_up') || v('hom_quad_low');
    if (h('hom_hemi')) add(3, `${SIDE[v('hom_hemi')]}同名半盲 → 対側の視索〜後頭葉`);
    if (h('hom_quad_up')) add(2, '同名上1/4盲 → 対側側頭葉（Meyerループ）');
    if (h('hom_quad_low')) add(2, '同名下1/4盲 → 対側頭頂葉の視放線');
    if (h('hom_hemi') && cog.length === 0 && !h('hemi') && !h('hemi_sens_f')) r.sub.push('他の徴候を伴わない同名半盲 → 後頭葉（PCA領域）');
    if (s && s !== 'B') r.side = opp(s); else if (s) r.side = 'B';
    r.ddx = ['inf', 'cemb', 'ich', 'pres', 'meta', 'glioma', 'tia', 'ms'];
  });

  /* ===== びまん性 ===== */
  L('diffuse', 'びまん性（両側大脳・髄膜・代謝性）', 'diff', (r, add) => {
    const focal = ['hemi', 'mono_ue', 'mono_le', 'neglect', 'cn3', 'cn6', 'face_c', 'face_p', 'hemi_sens_f', 'hom_hemi', 'limb_atax', 'cross_sens'].some(x => v(x) === 'R' || v(x) === 'L');
    if (h('meningeal')) add(4, '髄膜刺激徴候 → 髄膜（くも膜下腔）');
    if (h('meningeal') && ctx('fever')) add(1, '発熱');
    if (h('meningeal') && ctx('headache')) add(1, '頭痛');
    if (h('cons')) { add(2, '意識障害'); if (!focal) add(2, '明らかな局在徴候に乏しい'); }
    if (h('asterixis')) add(3, '羽ばたき振戦 → 代謝性脳症');
    if (h('myoclonus') && r.score > 0) add(1, 'ミオクローヌス');
    if (h('dementia')) add(2, '全般的な認知機能低下');
    if (h('papill')) add(1, '乳頭浮腫 → 頭蓋内圧亢進');
    if (r.score > 0 && focal && !h('meningeal')) add(-1, '局在徴候あり（局所病変＋二次的な意識障害も）');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = h('meningeal') ? ['sah', 'bmen', 'vmen', 'tbmen', 'carmen', 'hsv', 'cvt'] : ['metab', 'wern', 'ncse', 'tox', 'hsv', 'aie', 'bmen', 'sdh', 'cvt', 'pres', 'cjd', 'degen'];
  });

  out.forEach(r => { r.score = Math.max(r.score, 0); });
  return out.filter(r => r.score >= 3).sort((a, b) => b.score - a.score);
}

function conf(score) {
  return score >= 7 ? ['高', 'hi'] : score >= 5 ? ['中', 'mid'] : ['低', 'lo'];
}

/* 鑑別疾患のスコアリング */
function rankDdx(keys, S, extra) {
  const tempo = S.tempo || '';
  const age = S.age || '';
  return keys.map((k, i) => {
    const d = D[k];
    if (!d) return null;
    let s = 0;
    const tags = [];
    if (tempo) {
      if (d.t.includes(tempo)) { s += 3; tags.push('発症様式◯'); }
      else { s -= 3; tags.push('発症様式✕'); }
    }
    if (age && d.a && d.a[age]) { s += d.a[age]; tags.push('年齢'); }
    if (d.c) for (const [c, w] of Object.entries(d.c)) if (S['c_' + c]) { s += w; tags.push(LABEL['c_' + c]); }
    if (extra && extra[k]) { s += extra[k][0]; tags.push(extra[k][1]); }
    s -= i * 0.05; // 同点なら病巣ごとの頻度順（リスト順）
    return { key: k, name: d.n, score: s, tags, red: !!d.red, note: d.note || '', mismatch: tempo && !d.t.includes(tempo) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}

/* 多巣性の判定 */
function multifocal(levels) {
  const g = new Set(levels.filter(l => l.score >= 5 && ['sup', 'post', 'cord', 'opt'].includes(l.group)).map(l => l.group));
  if (g.size >= 2) return [...g];
  return null;
}

function analyze(S) {
  const levels = localize(S).slice(0, 6);
  levels.forEach(l => { l.dd = rankDdx(l.ddx || [], S, l.extra); l.conf = conf(l.score); });
  const mf = multifocal(levels);
  let mfDdx = null;
  if (mf) mfDdx = rankDdx(['ms', 'nmo', 'adem', 'meta', 'cemb', 'vaspn', 'abscess', 'pcnsl', 'carmen', 'scdb12'].filter(k => D[k]), S);
  return { levels, mf, mfDdx };
}

const API = { TEMPO, AGE, CTX, EXAM, SLEV, D, LABEL, SIDE, localize, rankDdx, analyze };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root.NLX = API;
})(typeof self !== 'undefined' ? self : this);
