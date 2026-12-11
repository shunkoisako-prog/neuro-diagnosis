/* 神経局在診断アシスト — 判定エンジン
 * 神経診察チェックリスト（テンプレート準拠）→ 所見の要約（derive）→ 病巣候補（localize）→ 問診で重み付けした鑑別疾患
 *
 * 局在の考え方の主な参考:
 *  - Blumenfeld H. Neuroanatomy through Clinical Cases. 3rd ed. Sinauer; 2021.
 *  - Brazis PW, Masdeu JC, Biller J. Localization in Clinical Neurology. 8th ed. Wolters Kluwer; 2021.
 *  - Campbell WW, Barohn RJ. DeJong's The Neurologic Examination. 8th ed. Wolters Kluwer; 2019.
 *  - Duffy JR. Motor Speech Disorders. 4th ed. Elsevier; 2019（構音障害の型）.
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
const CTXG = [
  ['随伴症状', [
    ['fever', '発熱'],
    ['headache', '頭痛'],
    ['pain', '頸部痛・背部痛・根性痛'],
    ['seizure', 'けいれん発作'],
    ['vertigo', '回転性めまい'],
    ['eyepain', '眼痛・眼球運動時痛'],
    ['fatig', '易疲労性・日内変動'],
    ['myalgia', '筋痛'],
    ['wtloss', '体重減少'],
  ]],
  ['併存症・既往歴', [
    ['vasc', '高血圧・脂質異常症'],
    ['dm', '糖尿病'],
    ['af', '心房細動・心疾患'],
    ['cancer', '悪性腫瘍', '既往・治療中'],
    ['immuno', '免疫抑制状態・HIV'],
    ['prinf', '先行感染', '1〜4週前の上気道炎・下痢'],
    ['trauma', '頭部・脊椎の外傷'],
    ['preg', '妊娠・産褥'],
    ['anticoag', '抗凝固薬・抗血小板薬'],
    ['drug', 'その他の薬剤', '抗精神病薬・制吐薬・化学療法・スタチン等'],
  ]],
  ['家族歴', [
    ['family', '神経疾患の家族歴'],
  ]],
  ['生活歴', [
    ['smoke', '喫煙'],
    ['alcohol', 'アルコール多飲'],
    ['malnut', '低栄養・偏食・胃切除後'],
    ['toxin', '有機溶剤・重金属・亜酸化窒素などへの曝露'],
  ]],
];
const CTX = CTXG.flatMap(g => g[1]);

/* ---------------- MMT ----------------
 * [id, 筋名, 髄節, 支配神経, 部位(neck/ue/le), 近位筋=1]
 */
const MUS = [
  ['m_nflex', '頸部屈曲', 'C1-C6', [], 'neck', 1],
  ['m_next', '頸部伸展', 'C1-C8', [], 'neck', 1],
  ['m_scm', '胸鎖乳突筋', 'C2-C3', ['副神経'], 'neck', 1],
  ['m_trap', '僧帽筋', 'C3-C4', ['副神経'], 'neck', 1],
  ['m_serr', '前鋸筋', 'C5-C7', ['長胸神経'], 'ue', 1],
  ['m_supra', '棘上筋', 'C5-C6', ['肩甲上神経'], 'ue', 1],
  ['m_infra', '棘下筋', 'C5-C6', ['肩甲上神経'], 'ue', 1],
  ['m_delt', '三角筋', 'C5-C6', ['腋窩神経'], 'ue', 1],
  ['m_bic', '上腕二頭筋', 'C5-C6', ['筋皮神経'], 'ue', 1],
  ['m_tri', '上腕三頭筋', 'C6-C8', ['橈骨神経'], 'ue', 1],
  ['m_wflex', '手根屈筋', 'C6-C8', ['正中神経', '尺骨神経'], 'ue', 0],
  ['m_wext', '手根伸筋', 'C6-C7', ['橈骨神経'], 'ue', 0],
  ['m_edc', '総指伸筋', 'C7-C8', ['橈骨神経'], 'ue', 0],
  ['m_fds', '浅指屈筋', 'C7-T1', ['正中神経'], 'ue', 0],
  ['m_fdp', '深指屈筋', 'C8-T1', ['正中神経', '尺骨神経'], 'ue', 0],
  ['m_apb', '短母指外転筋', 'C8-T1', ['正中神経'], 'ue', 0],
  ['m_fdi', '第一背側骨間筋', 'C8-T1', ['尺骨神経'], 'ue', 0],
  ['m_adm', '小指外転筋', 'C8-T1', ['尺骨神経'], 'ue', 0],
  ['m_ilio', '腸腰筋', 'L1-L3', ['大腿神経'], 'le', 1],
  ['m_hadd', '股関節内転', 'L2-L4', ['閉鎖神経'], 'le', 1],
  ['m_habd', '股関節外転', 'L4-S1', ['上殿神経'], 'le', 1],
  ['m_quad', '大腿四頭筋', 'L2-L4', ['大腿神経'], 'le', 1],
  ['m_ham', 'ハムストリングス', 'L5-S2', ['坐骨神経'], 'le', 1],
  ['m_ta', '前脛骨筋', 'L4-L5', ['深腓骨神経', '坐骨神経'], 'le', 0],
  ['m_gas', '下腿三頭筋', 'S1-S2', ['脛骨神経', '坐骨神経'], 'le', 0],
  ['m_fhb', '短母趾屈筋', 'S1-S2', ['脛骨神経', '坐骨神経'], 'le', 0],
  ['m_fhl', '長母趾屈筋', 'L5-S2', ['脛骨神経', '坐骨神経'], 'le', 0],
  ['m_ehl', '母趾伸筋', 'L5', ['深腓骨神経', '坐骨神経'], 'le', 0],
  ['m_edl', '趾伸筋', 'L5-S1', ['深腓骨神経', '坐骨神経'], 'le', 0],
];
const SEGS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'T1', 'L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2'];
const segRange = s => { const [a, b] = s.split('-'); const i = SEGS.indexOf(a), j = b ? SEGS.indexOf(b) : i; return SEGS.slice(i, j + 1); };

/* ---------------- 診察（神経診察チェックリストの項目順） ----------------
 * 項目: ['c',id,label,note] チェック / ['l',id,label,note] 右・左・両 / ['r',id,label] 腱反射（左右ごとに低下・亢進）
 *       ['t',id,label] 筋トーヌス / ['s',id,label,opts] 選択
 */
const SLEV = [['', 'なし'], ['C', '頸部〜上肢'], ['T', '体幹（胸部）'], ['L', '腰部・下肢以下']];
const EXAM = [
  ['hi', '意識・高次機能', [
    ['注意', [
      ['c', 'cons', '意識障害', 'JCS・GCSの低下'],
      ['c', 'orient', '見当識障害', '名前・日付・場所'],
      ['c', 'digit', '数字の順唱・逆唱の低下'],
    ]],
    ['記憶', [
      ['c', 'mem_imm', '即時再生の障害'],
      ['c', 'mem_delay', '遅延再生の障害', '近時記憶障害'],
      ['c', 'serial7', 'serial 7 の誤り', '計算障害'],
    ]],
    ['視空間認知', [
      ['l', 'neglect', '半側空間無視', '無視される側'],
      ['c', 'pent', 'ダブルペンタゴン模写の障害'],
      ['c', 'clock', '時計描画の障害'],
      ['c', 'cube', '立方体模写の障害'],
      ['c', 'rl_agn', '左右失認'],
      ['c', 'finger_agn', '手指失認'],
    ]],
    ['失行', [
      ['c', 'imit', '模倣の障害', '狐・鳩・逆狐'],
      ['c', 'ideational', '観念失行', '道具・系列動作の障害'],
      ['c', 'ideomotor', '観念運動性失行', 'ジェスチャー（パントマイム）の障害'],
    ]],
    ['その他', [
      ['c', 'cog_low', '認知機能検査の低下', 'MMSE・HDS-R'],
      ['c', 'fab_low', 'FAB の低下'],
    ]],
    ['言語（失語）', [
      ['c', 'lang_nf', '発語の流暢性低下', '非流暢・努力性'],
      ['c', 'lang_comp', '言語理解の障害', '口頭命令に従えない'],
      ['c', 'lang_name', '物品呼称の障害'],
      ['c', 'lang_rep', '復唱の障害'],
      ['c', 'lang_wf', '語想起の低下', '1分間の語想起'],
    ]],
    ['構音（型）', [
      ['c', 'dys_flaccid', '弛緩性', '開鼻声・気息性・子音の歪み'],
      ['c', 'dys_spastic', '痙性', '努力性・絞扼性・遅い'],
      ['c', 'dys_ataxic', '失調性', '断綴性・爆発性・不規則'],
      ['c', 'dys_hypo', '運動低下性', '小声・単調・加速'],
      ['c', 'dys_hyper', '運動過多性', '不規則な途切れ・変動'],
    ]],
    ['構音（その他）', [
      ['c', 'voice_hoarse', '嗄声'],
      ['c', 'voice_nasal', '開鼻声'],
      ['c', 'amr', 'AMR / SMR の異常'],
    ]],
  ]],
  ['cn', '脳神経', [
    ['嗅覚', [['l', 'olf', '嗅覚低下']]],
    ['視野', [
      ['l', 'vf_mono', '単眼の視野・視力障害'],
      ['c', 'bitemp', '両耳側半盲'],
      ['l', 'hom_hemi', '同名半盲', '欠損している視野の側'],
      ['l', 'hom_quad_up', '同名上1/4盲', '欠損側'],
      ['l', 'hom_quad_low', '同名下1/4盲', '欠損側'],
    ]],
    ['瞳孔・対光反射', [
      ['l', 'pupil_dil', '瞳孔散大・対光反射減弱'],
      ['l', 'horner', 'ホルネル症候群', '縮瞳＋軽度眼瞼下垂'],
      ['l', 'rapd', 'RAPD 陽性'],
    ]],
    ['眼球運動', [
      ['l', 'ptosis', '眼瞼下垂'],
      ['l', 'cn3', '動眼神経麻痺', '内転・上下転の制限'],
      ['l', 'cn4', '滑車神経麻痺', '内下方視の制限'],
      ['l', 'cn6', '外転神経麻痺', '外転制限'],
      ['l', 'ino', '核間性眼筋麻痺（MLF症候群）', '内転障害側'],
      ['l', 'hgaze', '水平注視麻痺', '向けない側'],
      ['c', 'vgaze', '垂直注視麻痺', '上方視優位'],
      ['l', 'conj_dev', '共同偏倚', '眼が向いている側'],
      ['c', 'sacc_slow', 'saccade の緩徐化', '垂直方向で目立つ'],
      ['c', 'sacc_dys', 'saccade の測定障害', '過大・過小'],
    ]],
    ['顔面感覚', [['l', 'face_sens', '顔面の感覚低下']]],
    ['顔面筋', [
      ['l', 'face_c', '中枢性顔面麻痺', '額のしわ寄せは保たれる'],
      ['l', 'face_p', '末梢性顔面麻痺', '額も麻痺'],
    ]],
    ['聴力', [['l', 'hearing', '難聴']]],
    ['めまい・眼振', [
      ['c', 'nyst', '眼振'],
      ['c', 'nyst_c', '中枢性を示唆する眼振', '垂直性・注視方向交代性'],
    ]],
    ['軟口蓋', [['l', 'palate', '軟口蓋の挙上不良', '挙上不良側（カーテン徴候）']]],
    ['舌', [
      ['c', 'tongue_atr', '舌萎縮・線維束性収縮'],
      ['l', 'tongue', '舌の偏倚', '偏る側'],
    ]],
  ]],
  ['mot', '運動', [
    ['不随意運動', [
      ['l', 'trem_rest', '振戦：安静時'],
      ['l', 'trem_post', '振戦：姿勢時'],
      ['l', 'trem_kin', '振戦：動作時・企図'],
      ['c', 'myoclonus', 'ミオクローヌス'],
      ['c', 'fasc', '線維束性収縮', '四肢・体幹'],
      ['l', 'chorea', 'ジスキネジア・舞踏運動・バリズム'],
      ['c', 'dystonia', 'ジストニア'],
      ['c', 'asterixis', '羽ばたき振戦'],
      ['x', 'memo_inv', '不随意運動：自由記述'],
    ]],
    ['筋トーヌス', [
      ['t', 'tone_neck', '頸部'], ['t', 'tone_ue', '上肢'], ['t', 'tone_le', '下肢'], ['t', 'tone_trunk', '体幹'],
    ]],
    ['筋力（スクリーニング）', [
      ['l', 'barre', '上肢 Barré 徴候 陽性'],
      ['l', 'frolling', 'finger-rolling 陽性', '回転が遅い側'],
      ['l', 'mingazzini', '下肢 Mingazzini 徴候 陽性'],
      ['n', 'grip_kg', '握力', 'kg（左右差20%以上で低い側を低下と判定）', { unit: 'kg', lr: 1 }],
      ['c', 'tug', 'TUG 延長'],
    ]],
    ['MMT：頸部・上肢（0〜5）', MUS.filter(m => m[4] !== 'le').map(m => [['m_nflex', 'm_next'].includes(m[0]) ? 'm1' : 'm', m[0], m[1], m[2]])],
    ['MMT：下肢（0〜5）', MUS.filter(m => m[4] === 'le').map(m => ['m', m[0], m[1], m[2]])],
    ['MMT メモ', [['l', 'atrophy', '筋萎縮']]],
  ]],
  ['ref', '反射', [
    ['頭部・顔面', [
      ['c', 'myerson', 'Myerson 徴候'],
      ['c', 'snout', '口輪筋反射（口尖らし）'],
      ['c', 'orbic', '眼輪筋反射の亢進'],
      ['c', 'jaw', '下顎反射の亢進'],
    ]],
    ['上肢（腱反射）', [
      ['r', 'rf_bic', '上腕二頭筋'], ['r', 'rf_tri', '上腕三頭筋'], ['r', 'rf_br', '腕橈骨筋'],
      ['r', 'rf_trap', '僧帽筋'], ['r', 'rf_delt', '三角筋'], ['r', 'rf_pec', '大胸筋'],
    ]],
    ['上肢（病的反射：陽性側）', [
      ['l', 'hoffmann', 'Hoffmann'], ['l', 'tromner', 'Trömner'], ['l', 'wartenberg', 'Wartenberg'], ['l', 'grasp', '把握反射'],
    ]],
    ['体幹', [
      ['r', 'rf_absm', '腹直筋反射'],
      ['l', 'abdcut', '腹皮反射の消失'],
    ]],
    ['下肢（腱反射）', [
      ['r', 'rf_pat', '膝蓋腱'], ['r', 'rf_supra', '上膝蓋反射'], ['r', 'rf_ach', 'アキレス腱'], ['r', 'rf_add', '内転筋'],
    ]],
    ['下肢（病的反射：陽性側）', [
      ['l', 'babinski', 'Babinski'], ['l', 'chaddock', 'Chaddock'], ['l', 'clon_ank', '足クローヌス'], ['l', 'clon_knee', '膝クローヌス'],
    ]],
  ]],
  ['gait', '姿勢・歩行', [
    ['座位', [['c', 'sit_unst', '座位不安定'], ['x', 'memo_sit', '座位：自由記述']]],
    ['立位', [
      ['c', 'stance', '閉脚立位 不可'],
      ['c', 'squat', '蹲踞 不可'],
      ['l', 'onefoot', '片足立ちの低下'],
      ['c', 'tandem', '継ぎ足歩行 不可'],
      ['c', 'romberg', 'Romberg 徴候 陽性'],
      ['c', 'mann', 'Mann 起立試験 陽性'],
      ['x', 'memo_stand', '立位：自由記述'],
    ]],
    ['歩行', [
      ['c', 'g_small', 'small step'],
      ['c', 'g_freeze', 'すくみ足'],
      ['c', 'g_turn', 'turning hesitation'],
      ['c', 'g_magnetic', 'magnetic gait'],
      ['c', 'g_wide', 'wide-based'],
      ['c', 'g_spastic', '痙性歩行'],
      ['c', 'g_atax', '失調性歩行'],
      ['x', 'memo_gait', '歩行：自由記述'],
    ]],
  ]],
  ['crd', '協調運動', [
    ['異常側を選択', [
      ['l', 'fnf', '指鼻指試験', '測定障害・運動分解・振戦'],
      ['l', 'tap_dec', '指タップ：振幅低下・減衰', '運動緩慢'],
      ['l', 'tap_rhy', '指タップ：リズム不整'],
      ['l', 'prosup', '回内回外運動の拙劣'],
      ['l', 'heel', '膝踵試験'],
      ['l', 'kneetap', '膝タップの拙劣'],
    ]],
  ]],
  ['sen', '感覚', [
    ['低下・消失側を選択', [
      ['l', 's_temp', '温覚'], ['l', 's_pain', '痛覚'], ['l', 's_touch', '触覚'],
      ['l', 's_vib', '振動覚'], ['l', 's_pos', '位置覚'], ['l', 's_dys', '異常感覚', 'しびれ・痛み'],
    ]],
    ['分布（所見・メモ）', [
      ['s', 'slev', '感覚レベル（体幹・四肢に境界）', SLEV],
      ['c', 'd_hemi', '半身型', '顔面を含むかは「顔面感覚」で判定'],
      ['c', 'd_cape', '宙吊り型（ケープ状）', '触覚は保たれる'],
      ['c', 'd_glove', '手袋靴下型'],
      ['c', 'd_saddle', 'サドル型'],
      ['c', 'd_derm', '皮膚分節（デルマトーム）型'],
      ['c', 'd_nerve', '単一末梢神経の支配域'],
    ]],
    ['所見・メモ', [['x', 'memo_sen', '感覚：自由記述']]],
  ]],
  ['aut', '自律神経系', [
    ['', [
      ['c', 'constip', '便秘'],
      ['c', 'uri', '排尿障害', '頻尿・尿意切迫・排出障害'],
      ['n', 'pvr_ml', '残尿量', 'mL（100 mL以上を排出障害と判定）', { unit: 'mL' }],
      ['c', 'orth', '起立性低血圧', '数値を入力しない場合はこちらで選択'],
      ['sh', 'sh', 'シェロング試験', '臥位・立位の血圧・脈拍を入力すると自動判定'],
      ['l', 'sweat', '発汗障害'],
    ]],
  ]],
  ['oth', 'その他（髄膜刺激徴候・神経根）', [
    ['', [
      ['c', 'meningeal', '髄膜刺激徴候', '項部硬直・Kernig・Brudzinski'],
      ['l', 'lasegue', 'Lasègue テスト 陽性'],
      ['l', 'jackson', 'Jackson テスト 陽性'],
      ['l', 'spurling', 'Spurling テスト 陽性'],
    ]],
  ]],
];
const TONE = [['', '正常'], ['lo', '減弱'], ['sp', '痙縮'], ['rg', '固縮'], ['pt', 'パラトニア']];
const MMTG = ['5', '5-', '4+', '4', '4-', '3+', '3', '3-', '2+', '2', '2-', '1', '0'];
/* MMT の段階を数値化（4+ = 4.3, 4- = 3.7）。5- 以下を「低下」と判定 */
const mnum = v => { if (v === undefined || v === null || v === '') return null; const n = parseFloat(v); return v.endsWith('+') ? n + 0.3 : v.endsWith('-') ? n - 0.3 : n; };
const MMT_WEAK = 4.8;
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : null; };
const SH_T = [['sup', '臥位安静時'], ['0', '立位直後'], ['1', '立位1分後'], ['2', '立位2分後'], ['3', '立位3分後'], ['5', '立位5分後']];
const RFG = ['-', '±', '+', '++', '+++', '++++'];
/* シート構成：問診のあと 5シート＋結果 */
const SHEETS = [
  ['hi', '高次脳', ['hi']],
  ['cn', '脳神経', ['cn']],
  ['mot', '運動', ['mot', 'ref', 'crd', 'gait']],
  ['sen', '感覚', ['sen']],
  ['aut', '自律神経', ['aut', 'oth']],
];

const LABEL = {}, KIND = {};
EXAM.forEach(([, sec, blocks]) => blocks.forEach(([sub, items]) => items.forEach(([k, id, l]) => {
  const isM = id.startsWith('m_');
  LABEL[id] = isM ? `MMT ${l}` : (sub.startsWith('構音（型）') ? `${l}構音障害` : l);
  KIND[id] = k;
})));
CTX.forEach(([id, l]) => { LABEL['c_' + id] = l; });

const D = {
  inf: { n: '脳梗塞', t: ['sud'], c: { vasc: 2, af: 2, smoke: 1, dm: 1 }, a: { m: 1, o: 1 }, red: 1 },
  lac: { n: 'ラクナ梗塞・BAD（分枝粥腫型）', t: ['sud', 'acu'], c: { vasc: 2, dm: 1, smoke: 1 }, a: { m: 1, o: 1 }, red: 1, note: 'BADは数日かけて進行しうる' },
  cemb: { n: '心原性脳塞栓症', t: ['sud'], c: { af: 4 }, a: { o: 1 }, red: 1 },
  ich: { n: '脳出血', t: ['sud', 'acu'], c: { vasc: 2, anticoag: 2, headache: 1 }, a: { m: 1, o: 1 }, red: 1 },
  sah: { n: 'くも膜下出血', t: ['sud'], c: { headache: 4 }, red: 1 },
  tia: { n: 'TIA', t: ['tra'], c: { vasc: 2, af: 2 }, a: { o: 1 }, red: 1 },
  dissect: { n: '椎骨・頸動脈解離', t: ['sud', 'acu'], c: { headache: 2, pain: 2, trauma: 1 }, a: { y: 2 }, red: 1, note: '後頸部痛・頭痛の先行' },
  cvt: { n: '脳静脈・静脈洞血栓症', t: ['acu', 'sub'], c: { headache: 2, preg: 3, seizure: 1, cancer: 1 }, a: { y: 1 }, red: 1 },
  pres: { n: 'PRES（可逆性後頭葉白質脳症）', t: ['acu'], c: { seizure: 2, preg: 2, headache: 1, drug: 1, immuno: 1 } },
  sdh: { n: '硬膜下血腫', t: ['sub', 'chr', 'acu'], c: { trauma: 3, anticoag: 2, alcohol: 1 }, a: { o: 2 }, red: 1 },
  glioma: { n: '原発性脳腫瘍（神経膠腫など）', t: ['sub', 'chr'], c: { seizure: 1, headache: 1 } },
  meta: { n: '転移性腫瘍', t: ['sub', 'chr'], c: { cancer: 4, wtloss: 1, smoke: 1 }, a: { o: 1 } },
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
  wern: { n: 'ウェルニッケ脳症', t: ['acu', 'sub'], c: { alcohol: 4, malnut: 3 }, red: 1, note: '疑えばビタミンB1を先行投与' },
  ncse: { n: '非けいれん性てんかん重積・発作後麻痺', t: ['acu', 'tra'], c: { seizure: 4 } },
  tox: { n: '薬剤性・中毒性', t: ['acu', 'sub'], c: { drug: 4, toxin: 4, alcohol: 1 } },
  pd: { n: 'パーキンソン病', t: ['chr'], a: { m: 1, o: 1 } },
  apd: { n: '非定型パーキンソニズム（MSA・PSP・CBS・DLB）', t: ['chr'], a: { o: 1 } },
  dip: { n: '薬剤性パーキンソニズム', t: ['sub', 'chr'], c: { drug: 4 } },
  hd: { n: 'ハンチントン病など遺伝性舞踏病', t: ['chr'], c: { family: 4 } },
  nkh: { n: '非ケトン性高血糖による舞踏・バリズム', t: ['acu', 'sub'], c: { dm: 4 }, a: { o: 1 } },
  wilson: { n: 'ウィルソン病', t: ['chr', 'sub'], a: { y: 3 } },
  ods: { n: '浸透圧性脱髄症候群', t: ['acu', 'sub'], c: { alcohol: 2, malnut: 1 }, note: '低Na血症の急速補正後' },
  listeria: { n: 'リステリア菱脳炎', t: ['acu', 'sub'], c: { fever: 2, immuno: 2 }, red: 1 },
  bbe: { n: 'Fisher症候群・Bickerstaff脳幹脳炎', t: ['acu'], c: { prinf: 4 } },
  aneur: { n: '脳動脈瘤（IC-PCなど）による圧迫', t: ['sud', 'acu'], c: { headache: 2 }, red: 1 },
  dmcn: { n: '微小血管性（糖尿病性）脳神経麻痺', t: ['acu'], c: { dm: 3, vasc: 1 }, a: { m: 1, o: 1 }, note: '瞳孔は回避されることが多い' },
  cav: { n: '海綿静脈洞・眼窩尖端病変（Tolosa-Hunt・CCF・腫瘍・感染）', t: ['acu', 'sub'], c: { headache: 2, eyepain: 2, fever: 1 }, red: 1 },
  gca: { n: '巨細胞性動脈炎', t: ['sud', 'acu'], c: { headache: 2 }, a: { o: 3 }, red: 1 },
  bell: { n: 'Bell麻痺・Ramsay Hunt症候群', t: ['acu'] },
  cpa: { n: '小脳橋角部腫瘍（聴神経鞘腫など）', t: ['chr'] },
  icp: { n: '頭蓋内圧亢進（特発性・腫瘍・静脈洞血栓）', t: ['sub', 'chr'], c: { headache: 2 } },
  pcd: { n: '傍腫瘍性小脳変性症', t: ['sub'], c: { cancer: 3, wtloss: 1, smoke: 1 } },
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
  scdb12: { n: '亜急性連合性脊髄変性症（B12・銅欠乏）', t: ['sub', 'chr'], c: { malnut: 4, alcohol: 2, toxin: 3, drug: 1 }, note: '胃切除後・亜酸化窒素・メトホルミン' },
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
  alcpn: { n: 'アルコール性・栄養障害性ニューロパチー（B1・B12欠乏）', t: ['sub', 'chr'], c: { alcohol: 4, malnut: 3 } },
  drugpn: { n: '薬剤性・中毒性ニューロパチー（化学療法・有機溶剤・重金属など）', t: ['sub', 'chr'], c: { drug: 4, toxin: 4, cancer: 1 } },
  parapn: { n: '傍腫瘍性・パラプロテイン血症性ニューロパチー', t: ['sub', 'chr'], c: { cancer: 3, wtloss: 2 } },
  herpn: { n: '遺伝性ニューロパチー（CMT・ATTR）', t: ['chr'], c: { family: 4 } },
  vaspn: { n: '血管炎性ニューロパチー', t: ['sub', 'acu'], c: { pain: 2, wtloss: 2, fever: 2 }, red: 1 },
  entrap: { n: '圧迫・絞扼性ニューロパチー（橈骨・腓骨神経麻痺、手根管症候群）', t: ['acu', 'chr'], c: { alcohol: 1, trauma: 1 } },
  hnpp: { n: 'HNPP（遺伝性圧脆弱性ニューロパチー）', t: ['acu', 'rel'], c: { family: 3 } },
  mg: { n: '重症筋無力症', t: ['sub', 'chr', 'rel'], c: { fatig: 4 }, red: 1, note: '球症状・呼吸不全（クリーゼ）に注意' },
  lems: { n: 'ランバート・イートン筋無力症候群', t: ['sub', 'chr'], c: { cancer: 3, fatig: 1, smoke: 2 } },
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
  dlb: { n: 'レビー小体型認知症', t: ['chr'], a: { o: 2 }, note: '認知変動・幻視・RBD' },
  vpark: { n: '血管性パーキンソニズム', t: ['chr', 'sub'], c: { vasc: 2 }, a: { o: 1 }, note: '下半身優位・歩行障害主体' },
  nph: { n: '特発性正常圧水頭症', t: ['chr'], a: { o: 2 }, note: '歩行障害・認知障害・排尿障害' },
  svd: { n: '脳小血管病（多発ラクナ梗塞・白質病変）', t: ['chr', 'sub'], c: { vasc: 3, dm: 1 }, a: { o: 2 } },
};

/* ---------------- helpers ---------------- */
const SIDE = { R: '右', L: '左', B: '両側' };
const opp = s => (s === 'R' ? 'L' : s === 'L' ? 'R' : s);
const merge = (a, b) => (!b ? a || null : !a ? b : a === b ? a : 'B');
const has = (s, x) => s === x || s === 'B';
const COG = ['aph_nf', 'aph_f', 'neglect', 'apraxia', 'gerst', 'constr', 'frontal'];
const BRAINSTEM_CN = ['cn3', 'cn4', 'cn6', 'ino', 'hgaze', 'face_p', 'cross_sens', 'tongue', 'horner', 'vgaze'];
const SENS = ['hemi_sens_f', 'hemi_sens_nf', 'cross_sens', 'bs', 'cape', 'post_col', 'glove', 'saddle', 'derm', 'mononerve', 'face_sens', 'sens_any'];
const LONG = ['hemi', 'mono_ue', 'mono_le', 'para', 'tetra', 'hyperref', 'babinski', 'hoffmann', 'hemi_sens_f', 'hemi_sens_nf', 'bs', 'cross_sens'];

/* ===== チェックリスト → 所見の要約 ===== */
/* 入力の正規化：「両（右＞左）」などの左右差、MMT・腱反射の段階を内部表現に変換 */
function normalize(S0) {
  const S = {}, DOM = {}, GR = {};
  for (const [k, val] of Object.entries(S0)) {
    if (val === 'BR' || val === 'BL') { S[k] = 'B'; DOM[k] = val[1]; continue; }
    if (k.startsWith('m_') && typeof val === 'string') { if (mnum(val) <= MMT_WEAK) S[k] = 'B'; GR[k] = val; continue; }
    if (k.startsWith('m_') && val && typeof val === 'object') {
      const w = ['R', 'L'].filter(x => val[x] !== undefined && mnum(val[x]) <= MMT_WEAK);
      if (w.length) S[k] = w.length === 2 ? 'B' : w[0];
      if (w.length === 2 && mnum(val.R) !== mnum(val.L)) DOM[k] = mnum(val.R) < mnum(val.L) ? 'R' : 'L';
      GR[k] = val;
      continue;
    }
    if (k.startsWith('rf_') && val && typeof val === 'object') {
      const i = x => (val[x] === undefined ? null : RFG.indexOf(val[x]));
      const o = {};
      ['R', 'L'].forEach(x => {
        const a = i(x), b = i(x === 'R' ? 'L' : 'R');
        if (a === null) return;
        if (a >= 4 || (a === 3 && b !== null && b <= 2)) o[x] = 'hi';
        else if (a <= 1) o[x] = 'lo';
      });
      if (Object.keys(o).length) S[k] = o;
      if (i('R') !== null && i('L') !== null && i('R') !== i('L') && (i('R') >= 3 || i('L') >= 3)) DOM[k] = i('R') > i('L') ? 'R' : 'L';
      GR[k] = val;
      continue;
    }
    S[k] = val;
  }
  return { S, DOM, GR };
}

function derive(S0) {
  const { S, DOM, GR } = normalize(S0);
  const F = {}, X = { hints: [], extra: {}, dom: {} };
  const g = id => S[id] || null;
  const hint = t => X.hints.push(t);
  // そのまま使う項目
  ['cons', 'neglect', 'bitemp', 'hom_hemi', 'hom_quad_up', 'hom_quad_low', 'horner', 'cn3', 'cn4', 'cn6', 'ino', 'hgaze', 'vgaze', 'conj_dev',
    'face_sens', 'face_c', 'face_p', 'hearing', 'tongue', 'tongue_atr', 'myoclonus', 'fasc', 'chorea', 'dystonia', 'asterixis', 'jaw',
    'meningeal', 'orth', 'atrophy', 'olf', 'sacc_slow', 'sacc_dys', 'myerson', 'ptosis'].forEach(k => { if (S[k]) F[k] = S[k]; });
  Object.keys(S).forEach(k => { if (k.startsWith('c_') || ['tempo', 'age', 'slev'].includes(k)) F[k] = S[k]; });

  /* 高次機能 */
  if (g('mem_delay')) F.amnesia = true;
  if (g('orient') || g('digit') || g('mem_imm')) F.attn = true;
  if (g('cog_low')) F.dementia = true;
  if (g('pent') || g('clock') || g('cube')) F.constr = true;
  const gst = ['rl_agn', 'finger_agn', 'serial7'].filter(g);
  if (gst.length >= 2 && (g('rl_agn') || g('finger_agn'))) { F.gerst = true; hint(`ゲルストマン症候群の要素（${gst.map(x => LABEL[x]).join('・')}）→ 優位半球角回（失書も確認）`); }
  if (g('imit') || g('ideational') || g('ideomotor')) F.apraxia = true;
  if (g('grasp') || g('fab_low')) F.frontal = true;
  if (g('grasp') && g('grasp') !== 'B') X.graspSide = g('grasp');
  // 失語の型
  const nf = g('lang_nf'), comp = g('lang_comp'), rep = g('lang_rep'), nam = g('lang_name');
  if (nf && rep) { F.aph_nf = true; X.aph = comp ? '全失語／混合型（理解も障害）→ 優位半球の広範な病巣' : 'Broca 失語型（非流暢・復唱障害）→ 優位半球下前頭回周辺'; if (comp) F.aph_f = true; }
  else if (nf && !rep) { F.aph_nf = true; X.aph = comp ? '混合型超皮質性失語（復唱のみ保たれる）→ 分水嶺領域' : '超皮質性運動失語（復唱保持）→ 優位半球前頭葉内側・補足運動野（ACA・分水嶺）'; }
  else if (comp && rep) { F.aph_f = true; X.aph = 'Wernicke 失語型（流暢・理解障害・復唱障害）→ 優位半球上側頭回後部'; }
  else if (comp && !rep) { F.aph_f = true; X.aph = '超皮質性感覚失語（復唱保持）→ 側頭・頭頂・後頭接合部（MCA-PCA分水嶺）'; }
  else if (rep) { F.aph_f = true; X.aph = '伝導失語型（流暢・理解良好・復唱障害）→ 縁上回・弓状束'; }
  else if (nam) X.aph = '失名詞（呼称障害のみ）→ 局在価値は低い（左側頭葉・びまん性病変・初期変性疾患でも）';
  if (X.aph) hint('失語：' + X.aph);
  if (g('lang_wf') && !nf && !comp) { F.frontal = true; hint('語想起の低下（失語なし）→ 前頭葉機能障害'); }
  // 構音
  const dys = ['dys_flaccid', 'dys_spastic', 'dys_ataxic', 'dys_hypo', 'dys_hyper'].filter(g);
  dys.forEach(k => { F[k] = true; });
  if (dys.length || g('voice_hoarse') || g('voice_nasal') || g('amr')) F.dysarthria = true;
  if (g('dys_ataxic')) F.scan = true;
  const dysMap = { dys_flaccid: '下位運動ニューロン（延髄・下位脳神経）・神経筋接合部・筋', dys_spastic: '両側の上位運動ニューロン（皮質延髄路）', dys_ataxic: '小脳・小脳路', dys_hypo: '黒質線条体系（パーキンソニズム）', dys_hyper: '基底核（舞踏病・ジストニアなど）' };
  dys.forEach(k => hint(`${LABEL[k]} → ${dysMap[k]}`));
  if (g('dys_flaccid') && g('dys_spastic')) hint('痙性＋弛緩性の混合性構音障害 → ALS を示唆');
  if (g('palate') || g('voice_hoarse')) F.dysphagia = true;
  if (g('palate')) F.palate = g('palate');
  /* 脳神経 */
  if (g('vf_mono') || g('rapd')) F.mono_vis = merge(g('vf_mono'), g('rapd'));
  if (g('cn3') && g('pupil_dil') && (has(g('pupil_dil'), g('cn3')) || has(g('cn3'), g('pupil_dil')))) F.cn3_pupil = true;
  if (g('pupil_dil') && !g('cn3')) hint('動眼神経麻痺を伴わない瞳孔散大 → 薬剤性・緊張性瞳孔・眼局所も（動眼神経の不全麻痺は眼球運動を再確認）');
  if (g('ptosis') && g('c_fatig')) F.ptosis_fat = true;
  if (g('nyst') || g('nyst_c')) F.nyst = true;
  if (g('nyst_c')) F.nyst_c = true;
  if (g('olf')) hint('嗅覚低下 → パーキンソン病・DLB の前駆症状、片側なら前頭蓋底病変（嗅窩髄膜腫など）');
  if (g('sacc_slow')) hint('saccade の緩徐化（垂直優位）→ PSP を示唆');

  /* 不随意運動・トーヌス */
  if (g('trem_rest')) F.rest_trem = g('trem_rest');
  if (g('trem_post') && !g('trem_rest') && !g('trem_kin')) hint('姿勢時振戦のみ → 本態性振戦・生理的振戦の増強・薬剤性など（局在価値は低い）');
  const tones = ['tone_neck', 'tone_ue', 'tone_le', 'tone_trunk'];
  if (tones.some(t => g(t) === 'sp')) F.spastic = true;
  if (tones.some(t => g(t) === 'rg')) F.rigid = true;
  if (tones.some(t => g(t) === 'lo')) F.hypotonia = true;
  if (tones.some(t => g(t) === 'pt')) { F.paratonia = true; hint('パラトニア（Gegenhalten）→ 両側前頭葉・びまん性大脳障害（認知症・脳小血管病・代謝性脳症）'); }
  if ((g('tone_neck') === 'rg' || g('tone_trunk') === 'rg') && g('tone_ue') !== 'rg' && g('tone_le') !== 'rg') { X.axial = true; hint('体軸性固縮（頸部・体幹＞四肢）→ PSP を示唆'); }

  /* 筋力 */
  const W = { ueR: 0, ueL: 0, leR: 0, leL: 0 };
  const addW = (limb, s) => { if (!s) return; if (has(s, 'R')) W[limb + 'R'] = 1; if (has(s, 'L')) W[limb + 'L'] = 1; };
  /* 握力：左右差 20% 以上で低い側を低下とする（性別の基準値 AWGS2019：男性<28kg・女性<18kg は別途判断） */
  const gk = S0.grip_kg || {}, gR = num(gk.R), gL = num(gk.L);
  if (gR !== null && gL !== null && Math.max(gR, gL) > 0) {
    const lowS = gR < gL ? 'R' : gL < gR ? 'L' : null;
    if (lowS && (Math.max(gR, gL) - Math.min(gR, gL)) / Math.max(gR, gL) >= 0.2) { S.grip = lowS; hint(`握力の左右差（右${gR}kg・左${gL}kg）→ ${SIDE[lowS]}の筋力低下`); }
    if (Math.max(gR, gL) < 18) hint(`握力が両側とも低値（右${gR}kg・左${gL}kg）→ 全身性の筋力低下・サルコペニアも（AWGS2019：男性<28kg・女性<18kg）`);
  }
  ['barre', 'frolling', 'grip'].forEach(k => addW('ue', g(k)));
  addW('le', g('mingazzini'));
  const weak = { R: [], L: [] };
  MUS.forEach(m => { const s = g(m[0]); if (!s) return; if (m[4] !== 'neck') addW(m[4], s); ['R', 'L'].forEach(x => { if (has(s, x)) weak[x].push(m); }); });
  const nUE = W.ueR + W.ueL, nLE = W.leR + W.leL;
  if (nUE === 2 && nLE === 2) F.tetra = true;
  else if (nLE === 2 && nUE === 0) F.para = true;
  else {
    ['R', 'L'].forEach(x => {
      if (W['ue' + x] && W['le' + x]) F.hemi = merge(F.hemi, x);
      else if (W['ue' + x]) F.mono_ue = merge(F.mono_ue, x);
      else if (W['le' + x]) F.mono_le = merge(F.mono_le, x);
    });
    if (nUE === 2 && nLE === 0) hint('両上肢のみの筋力低下 → 頸髄中心部・前角（ALS）・両側腕神経叢（man-in-the-barrel は分水嶺梗塞も）');
  }
  if (g('frolling') || g('barre')) X.pyrUE = merge(g('frolling'), g('barre'));
  const fc = g('face_c');
  if (fc && fc !== 'B' && W['ue' + fc] && !W['le' + fc]) { F.face_arm = true; F.mono_ue = F.mono_ue || fc; }
  const all = [...new Set([...weak.R, ...weak.L])];
  const prox = all.filter(m => m[5]).length + (g('squat') ? 1 : 0), dist = all.filter(m => !m[5]).length;
  const bilat = f => weak.R.some(f) && weak.L.some(f);
  if (prox >= 2 && prox > dist && (bilat(m => m[5]) || g('squat'))) F.prox = true;
  if (dist >= 2 && dist > prox && bilat(m => !m[5])) F.dist = true;
  if (g('m_nflex') || g('m_next')) hint('頸部筋の筋力低下（首下がり）→ 重症筋無力症・ALS・筋炎・パーキンソン症候群');
  if (g('m_scm') || g('m_trap')) hint('胸鎖乳突筋・僧帽筋の低下 → 副神経（頸静脈孔・後頸三角）または C2–4、MG・ALS');
  // 単肢の髄節・末梢神経パターン
  X.rootFit = []; X.nerveFit = [];
  if (!F.tetra && !F.para) ['R', 'L'].forEach(x => ['ue', 'le'].forEach(limb => {
    const ms = weak[x].filter(m => m[4] === limb);
    if (!ms.length) return;
    if (F.hemi && has(F.hemi, x)) return;
    let segs = segRange(ms[0][2]);
    ms.forEach(m => { const r = segRange(m[2]); segs = segs.filter(s => r.includes(s)); });
    let nv = ms[0][3].slice();
    ms.forEach(m => { nv = nv.filter(n => m[3].includes(n)); });
    if (nv.length > 1) nv = nv.filter(n => n !== '坐骨神経');
    const names = ms.map(m => m[1]).join('・');
    if (segs.length) { X.rootFit.push({ side: x, limb, segs, n: ms.length }); hint(`${SIDE[x]}${limb === 'ue' ? '上肢' : '下肢'}（${names}）→ 共通髄節 ${segs.join('・')}${limb === 'ue' && segs.every(s => ['C5', 'C6'].includes(s)) ? '（または腕神経叢上神経幹）' : ''}`); }
    if (nv.length) { X.nerveFit.push({ side: x, limb, nerve: nv, n: ms.length }); hint(`${SIDE[x]}${limb === 'ue' ? '上肢' : '下肢'}（${names}）→ ${nv.join('／')}の支配に一致`); }
    if (!segs.length && !nv.length && ms.length >= 2) hint(`${SIDE[x]}${limb === 'ue' ? '上肢' : '下肢'}（${names}）は単一の髄節・神経で説明しにくい → 神経叢・複数根・中枢性も`);
  }));
  ['R', 'L'].forEach(x => {
    if (weak[x].some(m => m[0] === 'm_wext') && weak[x].some(m => m[0] === 'm_edc')) F.wristdrop = merge(F.wristdrop, x);
    if (weak[x].some(m => m[0] === 'm_ta')) F.footdrop = merge(F.footdrop, x);
  });
  if (F.footdrop) ['R', 'L'].forEach(x => {
    if (!has(F.footdrop, x)) return;
    const habd = weak[x].some(m => m[0] === 'm_habd'), tib = weak[x].some(m => ['m_fhl', 'm_gas'].includes(m[0]));
    if (habd || tib) hint(`${SIDE[x]}下垂足＋${habd ? '股関節外転' : '足底屈・母趾屈曲'}の低下 → 腓骨神経麻痺より L5 根（または坐骨神経）`);
  });

  /* 反射 */
  const rf = id => S[id] || {};
  const RUP = ['rf_bic', 'rf_tri', 'rf_br', 'rf_trap', 'rf_delt', 'rf_pec'], RLO = ['rf_pat', 'rf_supra', 'rf_ach', 'rf_add'];
  let hi = null, lo = null;
  [...RUP, ...RLO, 'rf_absm'].forEach(id => { const o = rf(id); ['R', 'L'].forEach(x => { if (o[x] === 'hi') hi = merge(hi, x); if (o[x] === 'lo') lo = merge(lo, x); }); });
  ['clon_ank', 'clon_knee'].forEach(k => { hi = merge(hi, g(k)); });
  if (hi) F.hyperref = hi;
  if (lo) F.hyporef = lo;
  const hof = merge(merge(g('hoffmann'), g('tromner')), g('wartenberg'));
  if (hof) F.hoffmann = hof;
  const bab = merge(g('babinski'), g('chaddock'));
  if (bab) F.babinski = bab;
  if (g('snout') || g('orbic')) F.snout = true;
  if (g('abdcut')) F.abdcut = g('abdcut');
  const anyHi = ids => ids.some(id => Object.values(rf(id)).includes('hi'));
  const anyLo = ids => ids.some(id => Object.values(rf(id)).includes('lo'));
  const upHi = anyHi(RUP) || !!hof, loHi = anyHi(RLO) || !!g('clon_ank') || !!g('clon_knee') || !!bab;
  if (upHi && loHi && !['R', 'L'].includes(F.hyperref) && !['R', 'L'].includes(F.babinski)) {
    if (g('jaw')) { X.refl = 'brain'; hint('下顎反射を含む全般的な腱反射亢進 → 橋より上位の両側性錐体路障害（両側大脳・脳幹）または ALS'); }
    else if (anyHi(['rf_trap', 'rf_delt', 'rf_pec'])) { X.refl = 'hc'; hint('肩甲・三角筋・大胸筋反射の亢進＋下顎反射正常 → C4 以上〜大後頭孔の頸髄レベル'); }
    else { X.refl = 'c'; hint('上下肢の反射亢進＋下顎反射正常 → 頸髄（または両側の上位病変）'); }
  }
  if (anyLo(['rf_bic', 'rf_br']) && (anyHi(['rf_tri']) || hof)) { X.refl = 'c56'; hint('上腕二頭筋・腕橈骨筋の低下＋上腕三頭筋亢進（逆転現象）→ C5–6 髄節の病変'); }
  const loHiB = ['R', 'L'].every(x => RLO.some(id => rf(id)[x] === 'hi') || has(bab, x));
  if (!upHi && loHiB && !F.hemi && !anyLo(RUP)) { X.refl = X.refl || 't'; hint('上肢は正常・下肢のみ亢進 → 胸髄以下の錐体路（両側傍矢状部・上位頸髄も否定はできない）'); }
  if (anyLo(RUP) && !anyHi(RUP) && loHi) hint('上肢反射低下＋下肢亢進 → 頸髄（前角・根を巻き込む頸椎症性脊髄症）や ALS');
  if (anyHi(['rf_pat', 'rf_supra']) && anyLo(['rf_ach'])) { X.patAch = true; hint('膝蓋腱亢進＋アキレス腱低下 → 上位運動ニューロン障害＋末梢神経/S1根障害の併存（亜急性連合性変性症・頸椎症＋腰部脊柱管狭窄・ALS・Friedreich失調症など）'); }
  if (g('abdcut') && loHi) hint('腹皮反射消失＋下肢の錐体路徴候 → 胸髄中部以上の錐体路障害（MS では早期から消失しやすい）');
  if (g('myerson')) hint('Myerson 徴候 → パーキンソニズム（前頭葉解放徴候としても）');

  /* 姿勢・歩行 */
  if (g('sit_unst')) F.trunk_atax = true;
  if (g('romberg')) F.post_col = true;
  if (g('g_small') || g('g_freeze') || g('g_turn')) F.g_park = true;
  if (g('g_magnetic')) { F.g_mag = true; hint('magnetic gait → 正常圧水頭症・両側前頭葉／脳室周囲白質病変（脳小血管病）'); }
  if (g('g_wide') || g('g_atax')) F.g_atax = true;
  if (g('g_spastic')) F.g_spastic = true;
  if (g('g_atax') || g('g_wide')) hint(g('romberg') ? '失調性・開脚歩行＋Romberg 陽性 → 感覚性失調（後索・後根・大径線維）' : '失調性・開脚歩行（Romberg 陰性）→ 小脳性失調');

  /* 協調運動 */
  let ax = null;
  ['fnf', 'heel', 'prosup', 'kneetap', 'tap_rhy', 'trem_kin'].forEach(k => { ax = merge(ax, g(k)); });
  if (ax) F.limb_atax = ax;
  if (g('tap_dec')) F.brady = g('tap_dec');

  /* 感覚 */
  const sup = merge(g('s_temp'), g('s_pain')), deep = merge(g('s_vib'), g('s_pos'));
  const body = merge(merge(sup, deep), merge(g('s_touch'), g('s_dys')));
  if (body) F.sens_any = body;
  const fs = g('face_sens');
  if (g('d_hemi') && (body === 'R' || body === 'L')) { if (fs && has(fs, body)) F.hemi_sens_f = body; else F.hemi_sens_nf = body; }
  if ((fs === 'R' || fs === 'L') && (sup || body) && (sup || body) === opp(fs)) F.cross_sens = fs;
  if ((deep === 'R' || deep === 'L') && sup === opp(deep) && !fs) F.bs = deep;
  if (g('d_cape')) F.cape = true;
  if (g('d_glove')) F.glove = true;
  if (g('d_saddle')) F.saddle = true;
  if (g('d_derm')) F.derm = body || 'B';
  if (g('d_nerve')) F.mononerve = body || 'B';
  if (deep === 'B' || (deep && g('d_glove'))) F.post_col = true;
  if (sup && !deep && !g('s_touch') && !F.cross_sens && !F.bs) hint('温痛覚のみの低下（解離性）→ 脊髄視床路・中心灰白質（空洞症・前脊髄動脈）、小径線維ニューロパチー');
  if (deep && !sup) hint('深部覚優位の低下 → 後索・後根・大径線維（B12欠乏・脊髄癆・感覚性ニューロノパチー）');
  if (body && !g('d_hemi') && !g('d_cape') && !g('d_glove') && !g('d_saddle') && !g('d_derm') && !g('d_nerve') && !g('slev') && !F.cross_sens && !F.bs) hint('感覚障害の「分布」を選ぶと局在の判定に反映されます');

  /* 自律神経・その他 */
  const pvr = num(S0.pvr_ml);
  if (pvr !== null && pvr >= 100) { S.pvr = true; hint(`残尿量 ${pvr} mL → 排出障害（神経因性膀胱：MSA・脊髄・馬尾・末梢神経）`); }
  if (g('uri') || g('pvr')) F.bladder = true;
  /* シェロング試験：立位3分以内に収縮期≥20 または 拡張期≥10 mmHg 低下で起立性低血圧（Freeman R, et al. Clin Auton Res 2011）
     ΔHR/ΔSBP <0.5 bpm/mmHg は神経原性を示唆（Norcliffe-Kaufmann L, et al. Ann Neurol 2018） */
  const sh = t => ({ s: num(S0['sh_' + t + '_s']), d: num(S0['sh_' + t + '_d']), h: num(S0['sh_' + t + '_h']) });
  const base = sh('sup');
  if (base.s !== null) {
    const early = ['0', '1', '2', '3'].map(sh), late = sh('5');
    const minS = Math.min(...early.map(x => x.s).filter(x => x !== null)), minD = Math.min(...early.map(x => x.d).filter(x => x !== null));
    const maxH = Math.max(...[...early, late].map(x => x.h).filter(x => x !== null));
    const dS = Number.isFinite(minS) ? base.s - minS : null, dD = base.d !== null && Number.isFinite(minD) ? base.d - minD : null;
    const dH = base.h !== null && Number.isFinite(maxH) ? maxH - base.h : null;
    const R = { dS, dD, dH };
    if ((dS !== null && dS >= 20) || (dD !== null && dD >= 10)) {
      R.pos = true; F.orth = true; S.orth = true;
      const ratio = dS !== null && dS > 0 && dH !== null ? dH / dS : null;
      R.ratio = ratio;
      hint(`シェロング試験陽性（収縮期 −${dS ?? '?'} / 拡張期 −${dD ?? '?'} mmHg、脈拍 +${dH ?? '?'}/分）→ 起立性低血圧` + (ratio !== null ? (ratio < 0.5 ? `。ΔHR/ΔSBP ${ratio.toFixed(2)}（<0.5）→ 神経原性（MSA・PD・DLB・PAF・自律神経ニューロパチー）を示唆` : `。ΔHR/ΔSBP ${ratio.toFixed(2)}（≥0.5）→ 非神経原性（脱水・薬剤など）寄り`) : ''));
    } else if (late.s !== null && (base.s - late.s >= 20 || (base.d !== null && late.d !== null && base.d - late.d >= 10))) {
      R.delayed = true; hint('立位5分で初めて基準を満たす血圧低下 → 遅発性起立性低血圧（軽症・早期の自律神経障害の可能性）');
    } else if (dH !== null && dH >= 30) {
      R.pots = true; hint(`血圧低下なく脈拍 +${dH}/分 → 体位性頻脈（POTS の基準は立位10分以内の持続的な +30/分以上）`);
    }
    X.schellong = R;
  }
  if (((g('orth') || F.orth) && (g('uri') || g('pvr'))) || ((g('orth') || F.orth) && g('constip'))) { X.dys_aut = true; hint('起立性低血圧＋排尿障害・便秘 → 自律神経不全（MSA・PD/DLB・純粋自律神経不全症・自律神経ニューロパチー）'); }
  if (g('sweat') && g('horner') && has(g('sweat'), g('horner'))) hint('ホルネル症候群＋同側の発汗低下 → 中枢性〜節前性（延髄外側・頸胸髄・肺尖部）');
  if (g('lasegue')) { F.rad_le = g('lasegue'); hint(`Lasègue 陽性（${SIDE[g('lasegue')]}）→ L5・S1 根の刺激`); }
  if (g('spurling') || g('jackson')) { F.rad_ue = merge(g('spurling'), g('jackson')); hint(`Spurling／Jackson 陽性（${SIDE[F.rad_ue]}）→ 頸部神経根症`); }
  /* 左右差の集計 */
  const tally = (ids, fn) => { let r = 0, l = 0; ids.forEach(id => { const d = fn ? fn(id) : DOM[id]; if (d === 'R') r++; if (d === 'L') l++; }); return r === l ? null : r > l ? 'R' : 'L'; };
  // 筋力：MMT の段階の合計（5−段階）＋スクリーニングの左右差
  let wR = 0, wL = 0;
  MUS.forEach(m => { const o = GR[m[0]]; if (!o || typeof o !== 'object') return; if (o.R !== undefined) wR += 5 - mnum(o.R); if (o.L !== undefined) wL += 5 - mnum(o.L); });
  ['barre', 'frolling', 'mingazzini', 'grip'].forEach(k => { const v0 = k === 'grip' ? S.grip : S0[k]; if (v0 === 'R' || v0 === 'BR') wR += 1; if (v0 === 'L' || v0 === 'BL') wL += 1; if (v0 === 'B') { wR += 1; wL += 1; } });
  const bilW = (W.ueR || W.leR) && (W.ueL || W.leL);
  if (bilW && wR !== wL) X.dom.motor = wR > wL ? 'R' : 'L';
  const hiIds = ['rf_bic', 'rf_tri', 'rf_br', 'rf_trap', 'rf_delt', 'rf_pec', 'rf_pat', 'rf_supra', 'rf_ach', 'rf_add', 'rf_absm', 'hoffmann', 'tromner', 'wartenberg', 'babinski', 'chaddock', 'clon_ank', 'clon_knee'];
  if (F.hyperref === 'B' || F.babinski === 'B' || F.hoffmann === 'B') X.dom.reflex = tally(hiIds);
  X.dom.sens = F.sens_any === 'B' ? tally(['s_temp', 's_pain', 's_touch', 's_vib', 's_pos', 's_dys']) : null;
  X.dom.park = tally(['trem_rest', 'tap_dec']);
  X.dom.atax = F.limb_atax === 'B' ? tally(['fnf', 'heel', 'prosup', 'kneetap', 'tap_rhy', 'trem_kin']) : null;
  const sd = x => (x === 'R' ? '右' : '左');
  if (X.dom.motor) hint(`両側性の筋力低下だが${sd(X.dom.motor)}優位（${sd(X.dom.motor)}＞${sd(opp(X.dom.motor))}）→ 一側優位の両側病変（脳幹・頸髄の偏在病変）、非対称性の末梢病変（血管炎・MMN・CIDP）、ALS も考慮`);
  if (X.dom.reflex) hint(`錐体路徴候は両側だが${sd(X.dom.reflex)}優位 → ${sd(X.dom.reflex)}側の錐体路障害がより強い（大脳・脳幹なら対側、脊髄なら同側の病変が優位）`);
  if (X.dom.sens) hint(`両側性の感覚障害だが${sd(X.dom.sens)}優位`);
  const parkB = F.rest_trem === 'B' || F.brady === 'B' || (F.rigid && !F.rest_trem && !F.brady);
  if (X.dom.park || F.rest_trem === 'R' || F.rest_trem === 'L' || F.brady === 'R' || F.brady === 'L') { X.parkAsym = true; if (F.rest_trem || F.brady) hint('パーキンソニズムに左右差あり → パーキンソン病を支持（PSP・MSA・薬剤性・血管性は対称性が多い）'); }
  else if (parkB && (F.brady || F.rest_trem)) { X.parkSym = true; hint('左右差に乏しいパーキンソニズム → 非定型パーキンソニズム・薬剤性・血管性も考慮'); }
  return { F, X };
}

/* ===== 局在の評価 ===== */
function localize(S, X) {
  X = X || { extra: {} };
  const v = id => S[id] || null;
  const h = id => !!S[id];
  const any = ids => ids.some(h);
  const cnt = ids => ids.filter(h).length;
  const slev = S.slev || '';
  const umn = any(['hyperref', 'babinski', 'hoffmann', 'spastic', 'jaw']);
  const sensAny = any(SENS) || !!slev;
  const cog = COG.filter(h);
  const bsCN = BRAINSTEM_CN.filter(h);
  const bodySide = v('hemi') || v('hemi_sens_nf') || v('babinski') || v('mono_ue') || v('mono_le') || v('sens_any');
  const lateralBody = bodySide === 'R' || bodySide === 'L';
  const crossedWith = id => { const s = v(id); return (s === 'R' || s === 'L') && lateralBody && bodySide === opp(s); };
  const ctx = k => !!S['c_' + k];
  const motor = any(['hemi', 'mono_ue', 'mono_le', 'para', 'tetra']);

  const out = [];
  const L = (key, name, group, fn) => {
    const r = { key, name, group, score: 0, why: [], neg: [], side: null, sub: [], extra: {} };
    const add = (p, t) => { r.score += p; if (t) (p >= 0 ? r.why : r.neg).push(t); };
    r.ex = (k, p, t) => { const e = r.extra[k] || [0, []]; e[0] += p; e[1].push(t); r.extra[k] = e; };
    fn(r, add);
    if (r.score > 0 && r.why.length) out.push(r);
  };
  const hemis = votes => {
    const s = [...new Set(votes.filter(x => x === 'R' || x === 'L' || x === 'B'))];
    return s.length === 0 ? null : s.length === 1 ? s[0] : 'B';
  };

  /* ===== テント上 ===== */
  L('cortex', '大脳皮質（皮質・皮質下白質）', 'sup', (r, add) => {
    const votes = [];
    if (h('aph_nf')) { add(3, '非流暢性失語 → 優位半球（通常左）前頭葉'); votes.push('L'); r.sub.push('前頭葉'); }
    if (h('aph_f')) { add(3, '理解障害・復唱障害を伴う失語 → 優位半球（通常左）側頭・頭頂葉'); votes.push('L'); r.sub.push('側頭葉'); }
    if (X.aph) r.sub.push('失語の型：' + X.aph);
    if (h('neglect')) { add(3, `${SIDE[v('neglect')]}半側空間無視 → 対側（通常右）頭頂葉`); votes.push(opp(v('neglect'))); r.sub.push('頭頂葉'); }
    if (h('gerst')) { add(3, 'ゲルストマン症候群の要素 → 優位半球の角回'); votes.push('L'); r.sub.push('頭頂葉'); }
    if (h('constr')) { add(2, '構成障害（図形模写・時計描画）→ 頭頂葉（劣位半球に多い）'); r.sub.push('頭頂葉'); }
    if (h('apraxia')) { add(2, '失行 → 優位半球頭頂葉・前頭葉'); r.sub.push('頭頂葉'); }
    if (h('paratonia')) { add(1, 'パラトニア → 前頭葉'); r.sub.push('前頭葉'); }
    if (h('frontal')) { add(2, '前頭葉徴候（把握反射・FAB低下・語想起低下）'); r.sub.push('前頭葉'); if (X.graspSide) votes.push(opp(X.graspSide)); }
    if (h('hom_quad_up')) { add(1, '同名上1/4盲 → 対側側頭葉（Meyerループ）'); votes.push(opp(v('hom_quad_up'))); }
    if (h('hom_quad_low')) { add(1, '同名下1/4盲 → 対側頭頂葉'); votes.push(opp(v('hom_quad_low'))); }
    if (h('hom_hemi') && cog.length) { add(1, '同名半盲を伴う'); votes.push(opp(v('hom_hemi'))); }
    if (h('amnesia') && !h('vgaze')) { add(1, '遅延再生障害 → 内側側頭葉（海馬）も'); r.sub.push('側頭葉内側'); }
    if (h('face_arm')) { add(2, '顔面・上肢優位の麻痺（下肢は保たれる）→ 対側中心前回外側（MCA領域）'); votes.push(opp(v('face_c'))); }
    if (h('conj_dev') && lateralBody && v('conj_dev') === opp(bodySide)) { add(2, '片麻痺と反対側（病巣側）を向く共同偏倚 → テント上（前頭眼野）'); votes.push(v('conj_dev')); }
    if (r.score > 0 && ctx('seizure')) add(1, 'けいれん発作 → 皮質病変を示唆');
    if (r.score > 0 && h('hemi')) votes.push(opp(v('hemi')));
    if (r.score > 0) {
      const cn = ['cn3', 'cn6', 'face_p', 'cross_sens', 'ino'].filter(h);
      if (cn.length) add(-2, '脳幹性の脳神経徴候は皮質では説明しにくい');
      if (any(['fasc', 'atrophy'])) add(-1, '下位運動ニューロン徴候は皮質では説明できない');
      if (slev) add(-2, '感覚レベルは脊髄を示唆');
    }
    r.side = hemis(votes);
    r.sub = [...new Set(r.sub)];
    const terr = [];
    if (h('face_arm') || h('aph_nf') || h('aph_f') || h('neglect')) terr.push('中大脳動脈（MCA）');
    if (h('mono_le') && h('frontal')) terr.push('前大脳動脈（ACA）：下肢優位＋前頭葉徴候');
    if (h('hom_hemi') && h('amnesia')) terr.push('後大脳動脈（PCA）');
    if (terr.length) r.sub.push('血管支配：' + terr.join('／'));
    r.ddx = ['inf', 'cemb', 'ich', 'tia', 'glioma', 'meta', 'sdh', 'hsv', 'aie', 'abscess', 'ncse', 'pres', 'cvt', 'ms', 'adem', 'pml', 'degen'];
    if (h('dementia') || h('constr')) r.ddx.push('dlb');
  });

  L('capsule', '皮質下深部（放線冠・内包）', 'sup', (r, add) => {
    if (!h('hemi') && !(h('face_c') && h('mono_ue'))) return;
    const hs = v('hemi') || v('mono_ue');
    if (hs === 'B') return;
    add(2, '片麻痺');
    if (h('face_c') && v('face_c') === hs) add(2, '同側の中枢性顔面麻痺を伴う（顔面・上肢・下肢が同程度なら内包を示唆）');
    if (h('face_arm')) add(-1, '顔面・上肢優位は皮質（MCA領域）寄り');
    if (cog.length === 0) add(1, '皮質徴候（失語・無視など）なし');
    if (h('hemi_sens_f') && v('hemi_sens_f') === hs) add(1, '同側の半身感覚障害（感覚運動卒中：内包〜視床）');
    if (h('limb_atax') && v('limb_atax') === hs) add(1, '同側の運動失調（失調性不全片麻痺）');
    if (h('dysarthria')) add(1, '構音障害（構音障害・手不器用症候群）');
    if (cog.length) add(-2 * Math.min(cog.length, 2), '皮質徴候あり');
    if (bsCN.some(crossedWith)) add(-3, '交代性の脳神経障害は脳幹を示唆');
    if (any(['fasc', 'atrophy'])) add(-1, '下位運動ニューロン徴候');
    r.side = opp(hs);
    r.sub.push('レンズ核線条体動脈・前脈絡叢動脈領域');
    r.ddx = ['lac', 'ich', 'inf', 'tia', 'ms', 'meta', 'glioma', 'pcnsl'];
  });

  L('pbp', '両側皮質延髄路（偽性球麻痺）', 'sup', (r, add) => {
    if (h('dys_spastic')) add(3, '痙性構音障害');
    if (h('jaw')) add(2, '下顎反射亢進');
    if (r.score === 0) return;
    if (h('snout')) add(1, '口尖らし・眼輪筋反射の亢進');
    if (h('dysphagia')) add(1, '嚥下障害');
    if (h('dys_flaccid') || h('tongue_atr')) r.neg.push('弛緩性要素・舌萎縮を伴えば ALS（上位＋下位運動ニューロン）');
    r.side = 'B';
    r.sub.push('両側の放線冠・内包・橋底部などの多発病変');
    r.ddx = ['svd', 'lac', 'als', 'apd', 'ms', 'inf', 'ods', 'degen'];
  });

  L('thal', '視床', 'sup', (r, add) => {
    let hit = false;
    if (h('hemi_sens_f')) {
      hit = true;
      add(3, '顔面を含む半身感覚障害 → 対側視床（VPL/VPM）〜内包後脚');
      if (!motor) add(1, '運動麻痺を伴わない（純粋感覚卒中）');
      if (cog.length === 0) add(1, '皮質徴候なし');
      if (h('limb_atax') && v('limb_atax') === v('hemi_sens_f')) add(1, '同側の運動失調（視床性失調）');
      r.side = opp(v('hemi_sens_f'));
    }
    if (h('vgaze') && (h('amnesia') || h('cons'))) {
      hit = true;
      add(3, '垂直注視麻痺＋健忘／意識障害 → 両側視床傍正中部（Percheron動脈）〜中脳');
      r.side = r.side || 'B';
    } else if (h('amnesia') && hit) add(1, '健忘');
    if (!hit) { r.score = 0; return; }
    if (cog.length) add(-1, '皮質徴候あり');
    r.ddx = ['lac', 'ich', 'inf', 'cvt', 'glioma', 'pcnsl', 'wern', 'ms'];
  });

  L('bg', '大脳基底核・錐体外路系', 'sup', (r, add) => {
    const pk = cnt(['rest_trem', 'brady', 'rigid']);
    if (h('brady') && (h('rest_trem') || h('rigid'))) { add(5, 'パーキンソニズム（運動緩慢＋振戦／固縮）→ 黒質線条体系'); if (h('rest_trem') && h('rigid')) add(1, '振戦・固縮をともに認める'); }
    else if (pk) add(pk + 1, 'パーキンソニズムの要素');
    if (h('g_park')) add(2, 'パーキンソン歩行（小刻み・すくみ足・方向転換の障害）');
    if (h('dys_hypo')) add(1, '運動低下性構音障害');
    if (h('myerson') && r.score > 0) add(1, 'Myerson 徴候');
    if (h('rest_trem') && v('rest_trem') !== 'B') r.sub.push(`振戦は${SIDE[v('rest_trem')]}優位 → 対側黒質線条体`);
    if (h('chorea')) { add(3, `${SIDE[v('chorea')]}の舞踏運動・バリズム → 対側線条体・視床下核`); r.side = v('chorea') === 'B' ? 'B' : opp(v('chorea')); if (h('dys_hyper')) add(1, '運動過多性構音障害'); }
    if (h('dystonia')) add(2, 'ジストニア → 被殻・淡蒼球など');
    const ls = v('rest_trem') || v('brady');
    if (!r.side && r.score > 0) r.side = ls && ls !== 'B' ? opp(ls) : 'B';
    if (r.score > 0 && !h('chorea')) {
      if (X.axial) r.ex('apd', 2, '体軸性固縮');
      if (h('sacc_slow') || h('vgaze')) r.ex('apd', 2, '垂直性眼球運動障害（PSP）');
      if (X.dys_aut || h('orth')) r.ex('apd', 2, '自律神経障害（MSA）');
      if (h('limb_atax') || h('scan')) r.ex('apd', 1, '小脳症状（MSA）');
      if (h('constr') || h('dementia')) r.ex('dlb', 2, '認知・視空間障害');
      if (h('olf')) { r.ex('pd', 1, '嗅覚低下'); r.ex('dlb', 1, '嗅覚低下'); }
      if (h('rest_trem')) r.ex('pd', 1, '安静時振戦');
      if (X.parkAsym) r.ex('pd', 2, '左右差あり');
      if (X.parkSym) { r.ex('apd', 1, '左右差に乏しい'); r.ex('dip', 1, '左右差に乏しい'); r.ex('vpark', 1, '左右差に乏しい'); }
    }
    r.ddx = h('chorea') ? ['nkh', 'inf', 'ich', 'hd', 'tox', 'wilson', 'aie'] : ['pd', 'apd', 'dlb', 'dip', 'vpark', 'nph', 'wilson', 'tox'];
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
    if (h('vgaze') && h('sacc_slow') && !h('cn3')) { r.neg.push('緩徐に進行する垂直性注視麻痺は PSP（中脳被蓋の変性）'); r.ex('apd', 3, 'PSP'); }
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['inf', 'ich', 'ms', 'wern', 'bbe', 'apd', 'glioma', 'meta', 'listeria', 'pcnsl'];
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
    if (h('nyst_c') && r.score > 0) add(1, '中枢性眼振');
    if (h('hemi') && h('limb_atax') && v('hemi') === v('limb_atax')) add(1, '失調性不全片麻痺（橋底部でも生じる）');
    if (h('tetra') && v('hgaze') === 'B') add(2, '四肢麻痺＋両側水平注視麻痺 → 橋底部（閉じ込め症候群）');
    if ((h('ptosis_fat') || ctx('fatig')) && !any(LONG) && !h('ino')) add(-2, '易疲労性あり → 神経筋接合部を優先');
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['lac', 'inf', 'ich', 'ms', 'ods', 'listeria', 'bbe', 'glioma', 'meta'];
  });

  L('med', '延髄', 'post', (r, add) => {
    if (h('cross_sens')) { add(4, `交代性感覚障害（${SIDE[v('cross_sens')]}顔面・対側頸部以下）→ ${SIDE[v('cross_sens')]}延髄外側（Wallenberg症候群）`); r.side = v('cross_sens'); }
    if (h('horner') && r.score > 0) add(2, `${SIDE[v('horner')]}ホルネル症候群（下行交感神経路）`);
    else if (h('horner') && (h('dysphagia') || h('limb_atax'))) { add(2, 'ホルネル症候群'); r.side = r.side || v('horner'); }
    if (h('palate')) { add(2, `${SIDE[v('palate')]}軟口蓋の挙上不良 → 疑核（延髄）・迷走神経`); r.side = r.side || v('palate'); }
    else if (h('dysphagia')) add(2, '嗄声 → 疑核（延髄）・迷走神経');
    if ((h('nyst') || ctx('vertigo')) && r.score > 0) add(1, 'めまい・眼振 → 前庭神経核');
    if (h('limb_atax') && r.score > 0 && (!r.side || v('limb_atax') === r.side)) add(1, '同側の運動失調（下小脳脚）');
    if (h('tongue')) {
      if (crossedWith('tongue')) { add(4, `舌の偏倚側と対側の片麻痺 → ${SIDE[v('tongue')]}延髄内側（Dejerine症候群）`); r.side = v('tongue'); }
      else if (h('tongue_atr')) add(2, '舌萎縮を伴う舌偏倚 → 舌下神経（核・末梢）');
    }
    if (h('dys_flaccid') && !h('dys_spastic')) add(2, '弛緩性構音障害 → 延髄運動核・下位脳神経（神経筋接合部・筋も）');
    if ((h('dysphagia') || h('dys_flaccid')) && h('tongue_atr')) { add(2, '球麻痺（構音・嚥下障害＋舌萎縮）→ 延髄運動核'); r.side = r.side || 'B'; }
    if (!r.side && r.score > 0) r.side = 'B';
    if (cog.length) add(-2, '皮質徴候あり');
    r.ddx = ['inf', 'dissect', 'ms', 'nmo', 'listeria', 'als', 'glioma', 'meta', 'bbe'];
  });

  L('cb', '小脳', 'post', (r, add) => {
    if (h('limb_atax')) { add(3, `${SIDE[v('limb_atax')]}四肢の運動失調 → 同側小脳半球`); r.side = v('limb_atax'); }
    if (h('trunk_atax')) { add(2, '体幹失調（座位不安定）→ 小脳虫部'); r.side = r.side || 'B'; r.sub.push('虫部'); }
    if (h('g_atax') && !h('post_col')) { add(2, '失調性・開脚歩行'); r.side = r.side || 'B'; }
    if (r.score === 0) return;
    if (h('scan')) add(1, '失調性構音障害');
    if (h('nyst')) add(1, '眼振');
    if (h('sacc_dys')) add(1, 'saccade の測定障害');
    if (h('hypotonia')) add(1, '筋緊張低下');
    if (ctx('vertigo')) add(1, '回転性めまい');
    if (h('hemi') && h('limb_atax') && v('hemi') === v('limb_atax')) add(-1, '同側に片麻痺あり（失調性不全片麻痺：内包・橋も）');
    if (h('post_col')) add(-2, '深部覚障害・Romberg 陽性 → 感覚性失調も考慮');
    if (h('cross_sens') || h('horner')) r.neg.push('交代性感覚障害・ホルネルを伴えば延髄外側（＋小脳）の後下小脳動脈（PICA）領域');
    if (X.dys_aut) r.ex('scd', 2, '自律神経障害（MSA-C）');
    r.ddx = ['inf', 'ich', 'alccb', 'tox', 'pcd', 'scd', 'ms', 'meta', 'wern', 'bbe', 'glioma'];
  });

  /* ===== 脊髄 ===== */
  const noBrain = () => cog.length === 0 && !any(['face_c', 'face_p', 'hemi_sens_f', 'cn3', 'cn6', 'ino', 'hgaze', 'cross_sens', 'face_sens', 'jaw', 'dys_spastic']);
  L('cordc', '頸髄', 'cord', (r, add) => {
    if (slev === 'C') add(4, '頸部〜上肢に及ぶ感覚レベル');
    if (h('cape')) add(4, '宙吊り型の解離性感覚障害 → 頸髄中心灰白質（前交連）');
    if (X.refl === 'c56') add(3, '反射の逆転現象 → C5–6 髄節');
    if (X.refl === 'hc' || X.refl === 'c') add(2, '上下肢の反射亢進（下顎反射は正常）');
    if (h('tetra')) { add(2, '四肢の筋力低下'); if (umn) add(1, '錐体路徴候を伴う'); }
    if (v('mono_ue') === 'B' && !h('mono_le')) add(2, '両上肢の筋力低下（下肢は保たれる）→ 頸髄中心部');
    if (h('bs') && slev !== 'T' && slev !== 'L' && (h('mono_ue') || h('hemi') || h('tetra'))) { add(3, `Brown-Séquard型（${SIDE[v('bs')]}側の半切、上肢を含む）`); r.side = v('bs'); }
    if (h('hemi') && umn && noBrain()) add(1, '顔面を含まない片麻痺 → 上位頸髄も考慮');
    if (h('hoffmann') && r.score > 0) add(1, 'Hoffmann・Trömner 陽性');
    if (h('post_col') && r.score > 0) add(1, '後索障害');
    if (h('bladder') && r.score > 0) add(1, '膀胱直腸障害');
    if (h('rad_ue') && r.score > 0) add(1, '頸部神経根症の徴候を伴う（頸椎症）');
    if (r.score > 0 && !noBrain()) add(-3, '顔面・脳神経・皮質の徴候は脊髄では説明できない');
    r.side = r.side || (r.score > 0 ? 'B' : null);
    if (X.patAch) r.ex('scdb12', 2, '膝蓋腱亢進＋アキレス腱低下');
    r.ddx = ['cspond', 'ctrauma', 'tm', 'nmo', 'ms', 'ccomp', 'epabs', 'ephem', 'cinf', 'ctumor', 'syrinx', 'scdb12', 'ham'];
  });

  L('cordt', '胸髄', 'cord', (r, add) => {
    if (slev === 'T') add(4, '体幹に感覚レベル');
    if (h('para')) add(umn ? 3 : 1, umn ? '痙性対麻痺（錐体路徴候あり）' : '対麻痺');
    if (h('g_spastic') && !h('tetra')) add(1, '痙性歩行');
    if (X.refl === 't') add(1, '下肢のみの反射亢進');
    if (h('post_col') && v('babinski') === 'B' && !h('para')) { add(3, '後索障害＋両側の錐体路徴候 → 脊髄の後索・側索（頸髄〜胸髄）'); r.sub.push('亜急性連合性変性症・HAM・頸椎症など'); }
    if (h('bs') && !h('tetra') && !h('mono_ue') && !h('hemi') && slev !== 'C') { add(3, `Brown-Séquard型（${SIDE[v('bs')]}側）`); r.side = v('bs'); }
    if (h('bladder') && r.score > 0) add(1, '膀胱直腸障害');
    if (h('post_col') && r.score > 0) add(1, '後索障害');
    if (h('abdcut') && r.score > 0) add(1, '腹皮反射消失');
    if (r.score > 0 && any(['tetra', 'mono_ue', 'hoffmann'])) add(-2, '上肢の障害があれば頸髄を考える');
    if (r.score > 0 && !noBrain()) add(-3, '顔面・脳神経・皮質の徴候は脊髄では説明できない');
    if (h('para') && umn && !slev) r.neg.push('感覚レベルのない痙性対麻痺は両側傍矢状部（ACA領域・髄膜腫）も鑑別');
    r.side = r.side || (r.score > 0 ? 'B' : null);
    if (X.patAch) r.ex('scdb12', 2, '膝蓋腱亢進＋アキレス腱低下');
    r.ddx = ['ccomp', 'tm', 'nmo', 'ms', 'epabs', 'ephem', 'cinf', 'davf', 'ctumor', 'scdb12', 'ham', 'hsp'];
  });

  L('cauda', '脊髄円錐・馬尾', 'cord', (r, add) => {
    if (h('saddle')) add(4, 'サドル型感覚障害');
    if (h('bladder') && (h('saddle') || h('para'))) add(2, '膀胱直腸障害');
    if (h('para') && h('hyporef')) add(2, '腱反射低下を伴う弛緩性対麻痺 → 馬尾');
    if (slev === 'L') add(2, '腰部以下の感覚障害');
    if (r.score > 0 && ctx('pain')) add(1, '腰痛・根性痛');
    if (r.score > 0 && h('babinski')) r.neg.push('Babinski 陽性なら円錐（上位運動ニューロン混在）または上位病変');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = ['cauda', 'disc', 'ccomp', 'epabs', 'ephem', 'davf', 'ctumor', 'carmen', 'gbs'];
  });

  /* ===== 末梢 ===== */
  L('root', '神経根', 'pns', (r, add) => {
    const rf = (X.rootFit || []).filter(x => x.segs.length <= 3);
    if (h('derm')) { add(4, '皮膚分節に沿う感覚障害'); r.side = v('derm'); }
    const bil = rf.length && rf.every(x => rf.some(y => y.limb === x.limb && y.side !== x.side));
    if (bil) { add(1, '両側対称の筋力低下が同じ髄節に一致（多根性・前角も）'); r.side = 'B'; }
    else rf.forEach(x => { add(x.n >= 2 ? 3 : 1, `${SIDE[x.side]}${x.limb === 'ue' ? '上肢' : '下肢'}の筋力低下が髄節 ${x.segs.join('・')} に一致`); r.side = merge(r.side, x.side); });
    if (h('rad_ue')) { add(2, 'Spurling／Jackson 陽性 → 頸部神経根'); r.side = merge(r.side, v('rad_ue')); }
    if (h('rad_le')) { add(2, 'Lasègue 陽性 → L5・S1 根'); r.side = merge(r.side, v('rad_le')); }
    if (r.score === 0) return;
    if ((h('mono_ue') || h('mono_le')) && h('hyporef')) add(1, '腱反射低下を伴う');
    if (ctx('pain')) add(1, '根性痛');
    if (umn) add(bil ? -2 : -1, '錐体路徴候 → 脊髄症・運動ニューロン疾患を考慮');
    if (motor && (h('hemi') || h('para') || h('tetra'))) add(-2, '片麻痺・対麻痺・四肢麻痺のパターン');
    r.ddx = ['disc', 'cspond', 'hz', 'dlrpn', 'ctumor', 'carmen', 'meta'];
  });

  L('mnd', '運動ニューロン（前角細胞＋錐体路）', 'pns', (r, add) => {
    const l = any(['fasc', 'atrophy', 'tongue_atr']);
    if (h('fasc')) add(3, '線維束性収縮');
    if (h('tongue_atr')) add(2, '舌萎縮・線維束性収縮');
    if (h('atrophy')) add(1, '筋萎縮');
    if (l && umn) add(3, '上位＋下位運動ニューロン徴候が併存');
    if (h('dys_flaccid') && h('dys_spastic')) add(2, '痙性＋弛緩性の混合性構音障害');
    if (r.score > 0 && !sensAny) add(1, '感覚障害なし');
    if (r.score > 0 && sensAny) add(-2, '感覚障害あり（ALSでは目立たない）');
    r.side = r.score > 0 ? 'B' : null;
    r.ddx = ['als', 'cspond', 'sbma', 'mmn', 'ctumor'];
    if (any(['tongue_atr', 'dys_flaccid', 'dys_spastic', 'jaw', 'dysphagia'])) { r.ex('als', 3, '球症状・下顎反射'); r.ex('cspond', -3, '球症状は頸椎症で説明できない'); }
  });

  L('poly', '末梢神経（多発ニューロパチー）', 'pns', (r, add) => {
    if (h('glove')) add(4, '手袋靴下型の感覚障害 → 長さ依存性');
    if (h('dist')) add(2, '遠位筋優位の筋力低下');
    if (h('hyporef') && v('hyporef') === 'B') add(2, '両側性の腱反射低下・消失');
    if (h('tetra') && h('hyporef')) add(2, '腱反射低下を伴う四肢の筋力低下（GBSパターン）');
    if (h('post_col') && r.score > 0) add(1, '感覚性失調（大径線維）');
    if ((h('orth') || X.dys_aut) && r.score > 0) add(1, '自律神経障害');
    if (h('atrophy') && h('dist')) add(1, '遠位筋萎縮');
    if (r.score > 0 && any(['babinski', 'hyperref'])) add(-2, '錐体路徴候 → 脊髄（亜急性連合性変性症など）の合併を考慮');
    if (r.score > 0 && slev) add(-2, '感覚レベルは脊髄を示唆');
    r.side = r.score > 0 ? 'B' : null;
    if (X.patAch) r.ex('scdb12', 2, '膝蓋腱亢進＋アキレス腱低下');
    if (X.dom.motor || X.dom.sens) { r.ex('vaspn', 2, '左右非対称'); r.ex('cidp', 1, '左右非対称'); r.ex('gbs', -1, '左右非対称'); }
    r.ddx = ['gbs', 'cidp', 'dpn', 'alcpn', 'drugpn', 'parapn', 'vaspn', 'herpn', 'scdb12'];
  });

  L('mono', '末梢神経（単神経障害・多発単神経炎）', 'pns', (r, add) => {
    const nf = X.nerveFit || [];
    if (h('mononerve')) { add(3, '単一末梢神経の支配域の感覚障害'); r.side = v('mononerve'); }
    nf.forEach(x => { add(x.n >= 2 ? 3 : 1, `${SIDE[x.side]}${x.nerve.join('／')}の支配筋に一致する筋力低下`); r.side = merge(r.side, x.side); });
    if (h('wristdrop')) r.sub.push('下垂手：橈骨神経（C7根・中心前回の手指領域も鑑別）');
    if (h('footdrop')) r.sub.push('下垂足：腓骨神経（L5根・坐骨神経も鑑別）');
    if (nf.length >= 2 && new Set(nf.map(x => x.nerve[0])).size >= 2) add(2, '複数の神経 → 多発単神経炎');
    if (r.score > 0 && umn) add(-2, '錐体路徴候あり');
    if (r.score > 0 && (h('hemi') || h('para') || h('tetra'))) add(-2, '片麻痺・対麻痺・四肢麻痺のパターン');
    r.ddx = ['entrap', 'vaspn', 'dpn', 'hnpp', 'mmn', 'dlrpn', 'disc'];
  });

  L('cranial', '脳神経（脳幹外：くも膜下腔・海綿静脈洞・眼窩）', 'pns', (r, add) => {
    const cns = ['cn3', 'cn4', 'cn6', 'face_p', 'face_sens', 'hearing'].filter(h);
    if (!cns.length) return;
    const isolated = !any(LONG) && cog.length === 0 && !any(['ino', 'hgaze', 'vgaze', 'cross_sens']);
    if (isolated) add(3, '長経路徴候を伴わない脳神経麻痺');
    else add(1, '脳神経麻痺');
    if (h('cn3') && h('cn3_pupil')) add(2, '瞳孔散大を伴う動眼神経麻痺 → 動脈瘤（IC-PC）による圧迫をまず除外');
    else if (h('cn3')) r.sub.push('瞳孔回避の動眼神経麻痺は微小血管性が多い（不全麻痺では瞳孔も要再評価）');
    const s3 = v('cn3') || v('cn6') || v('cn4');
    if (cnt(['cn3', 'cn4', 'cn6']) >= 2 && s3 !== 'B' && ['cn3', 'cn4', 'cn6', 'face_sens'].filter(h).every(x => v(x) === s3)) add(3, '同側の複数眼運動神経（±三叉神経第1枝）→ 海綿静脈洞・上眼窩裂・眼窩尖端');
    if (h('face_p') && h('hearing') && v('face_p') === v('hearing')) add(3, '同側の顔面神経麻痺＋難聴 → 小脳橋角部・内耳道');
    if (cns.length >= 2 && cns.some(x => v(x) === 'B')) add(1, '両側・多発の脳神経障害 → 髄膜（癌性・感染性）、GBS亜型、サルコイドーシスも');
    if (h('ptosis_fat') || ctx('fatig')) r.neg.push('易疲労性があれば重症筋無力症（瞳孔は正常）');
    if (!isolated) add(-2, '長経路徴候・脳幹徴候を伴う → 脳幹内病変を優先');
    r.side = [...new Set(cns.map(v))].length === 1 ? v(cns[0]) : 'B';
    const dd = [];
    if (h('cn3')) dd.push(h('cn3_pupil') ? 'aneur' : 'dmcn', h('cn3_pupil') ? 'dmcn' : 'aneur');
    if (cnt(['cn3', 'cn4', 'cn6']) >= 2) dd.push('cav');
    if (h('face_p')) dd.push('bell');
    if (h('hearing')) dd.push('cpa');
    if (h('cn6')) dd.push('dmcn', 'icp');
    dd.push('bbe', 'mg', 'cav', 'carmen', 'gca', 'meta');
    r.ddx = [...new Set(dd)];
    if (h('cn3') && h('cn3_pupil')) r.ex('aneur', 4, '瞳孔散大');
  });

  L('nmj', '神経筋接合部', 'pns', (r, add) => {
    if (h('ptosis_fat')) add(4, '眼瞼下垂＋易疲労性');
    if (ctx('fatig')) add(3, '易疲労性・日内変動（問診）');
    if (r.score === 0) return;
    if ((h('ptosis') || any(['cn3', 'cn4', 'cn6'])) && !h('cn3_pupil')) add(1, '瞳孔正常の眼瞼下垂・眼球運動障害');
    if (h('prox')) add(1, '近位筋優位の筋力低下');
    if (h('dysarthria') || h('dysphagia')) add(1, '球症状');
    if (sensAny) add(-2, '感覚障害あり');
    if (h('cn3_pupil')) add(-2, '瞳孔異常は神経筋接合部では説明しにくい');
    if (umn) add(-1, '錐体路徴候あり');
    if (h('hyporef') && (h('orth') || X.dys_aut)) r.sub.push('腱反射低下＋自律神経障害なら LEMS');
    r.side = 'B';
    r.ddx = ['mg', 'lems', 'botul', 'tox'];
  });

  L('muscle', '筋', 'pns', (r, add) => {
    if (h('prox')) add(3, '近位筋優位の筋力低下（両側）');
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
    if (h('mono_vis')) { add(4, `${SIDE[v('mono_vis')]}眼の視力・視野障害／RAPD（視交叉より前）`); r.side = v('mono_vis'); }
    if (r.score > 0 && ctx('eyepain')) add(1, '眼球運動時痛 → 視神経炎');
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
    if (h('hom_hemi') && cog.length === 0 && !motor && !h('hemi_sens_f')) r.sub.push('他の徴候を伴わない同名半盲 → 後頭葉（PCA領域）');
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
    if (h('attn') && (h('cons') || !focal)) add(1, '見当識・注意障害（意識変容）');
    if (h('asterixis')) add(3, '羽ばたき振戦 → 代謝性脳症');
    if (h('myoclonus') && r.score > 0) add(1, 'ミオクローヌス');
    if (h('dementia')) add(2, '全般的な認知機能低下');
    if (h('paratonia')) add(1, 'パラトニア（両側前頭葉・びまん性）');
    if (h('g_mag')) add(2, 'magnetic gait → 正常圧水頭症・両側前頭葉／白質病変');
    if (r.score > 0 && focal && !h('meningeal')) add(-1, '局在徴候あり（局所病変＋二次的な意識障害も）');
    r.side = r.score > 0 ? 'B' : null;
    if (h('g_mag')) { r.ex('nph', 3, 'magnetic gait'); r.ex('svd', 2, 'magnetic gait'); if (h('bladder')) r.ex('nph', 1, '排尿障害'); if (h('dementia') || h('attn')) r.ex('nph', 1, '認知障害'); }
    r.ddx = h('meningeal') ? ['sah', 'bmen', 'vmen', 'tbmen', 'carmen', 'hsv', 'cvt']
      : (h('cons') || h('asterixis') || h('attn')) ? ['metab', 'wern', 'ncse', 'tox', 'hsv', 'aie', 'bmen', 'sdh', 'cvt', 'pres', 'cjd', 'nph', 'degen']
      : ['degen', 'dlb', 'nph', 'svd', 'sdh', 'cjd', 'aie', 'metab'];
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
    if (extra && extra[k]) { s += extra[k][0]; if (extra[k][0] > 0) tags.push(...extra[k][1]); }
    s -= i * 0.05; // 同点なら病巣ごとの頻度順（リスト順）
    return { key: k, name: d.n, score: s, tags, red: !!d.red, note: d.note || '', mismatch: tempo && !d.t.includes(tempo) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}

/* 多巣性の判定 */
function multifocal(levels) {
  const g = new Set(levels.filter(l => l.score >= 5 && ['sup', 'post', 'cord', 'opt'].includes(l.group)).map(l => l.group));
  return g.size >= 2 ? [...g] : null;
}

function analyze(S) {
  const { F, X } = derive(S);
  const levels = localize(F, X).slice(0, 6);
  levels.forEach(l => {
    l.dd = rankDdx(l.ddx || [], F, l.extra); l.conf = conf(l.score);
    if (l.side === 'B') {
      const d = X.dom;
      l.dom = l.group === 'sup' && l.key === 'bg' ? d.park : l.key === 'cb' ? d.atax
        : ['sup', 'post'].includes(l.group) ? (d.reflex || d.motor) : (d.motor || d.sens || d.reflex);
      // 大脳・脳幹は症状の優位側と対側の病巣が優位（小脳・脊髄・末梢は同側）
      if (l.dom && (l.group === 'sup' || (l.group === 'post' && l.key !== 'cb'))) l.dom = opp(l.dom);
      l.dom = l.dom || null;
    }
  });
  const mf = multifocal(levels);
  const mfDdx = mf ? rankDdx(['ms', 'nmo', 'adem', 'meta', 'cemb', 'vaspn', 'abscess', 'pcnsl', 'carmen', 'scdb12'], F) : null;
  return { levels, mf, mfDdx, hints: X.hints, F, schellong: X.schellong || null };
}

const API = { TEMPO, AGE, CTX, CTXG, EXAM, SLEV, TONE, MUS, MMTG, SH_T, mnum, MMT_WEAK, num, RFG, SHEETS, D, LABEL, KIND, SIDE, derive, localize, rankDdx, analyze };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root.NLX = API;
})(typeof self !== 'undefined' ? self : this);
