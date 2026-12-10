# 神経局在診断アシスト（neuro-diagnosis）

神経診察所見（チェックリスト）と問診項目を入力すると、**それをきたしうる病巣**と**病巣ごとの主な鑑別疾患**を表示するスマホ用Webアプリ（PWA）です。

公開URL: https://shunkoisako-prog.github.io/neuro-diagnosis/

## 使い方
1. **問診**：発症様式（突発／急性／亜急性／慢性進行／再発寛解／一過性）、年齢、随伴症状・背景をタップ。
2. **診察所見**：陽性所見をチェック。左右のある所見は「右・左・両」を選択（再タップで解除）。
3. **結果**：病巣候補（側・確度・根拠・反する所見）と、問診で並べ替えた鑑別疾患（⚠＝見逃し注意）。複数部位の徴候があると「多巣性の可能性」を表示。
「結果をコピー」でカルテ貼り付け用のテキストを作成できます。

## 判定の仕組み
- `engine.js`：所見ごとに病巣（皮質・皮質下・視床・基底核・中脳・橋・延髄・小脳・頸髄・胸髄・円錐馬尾・神経根・運動ニューロン・多発／単神経障害・脳幹外の脳神経・神経筋接合部・筋・視覚路・びまん性）へ加点／減点し、3点以上を表示。Weber、Millard-Gubler、Wallenberg、Dejerine、one-and-a-half、Brown-Séquard などの症候群パターンは高い加点。
- 鑑別疾患：病巣ごとの代表疾患を、発症様式（一致＋3／不一致−3）・年齢・背景因子で並べ替え。
- スコアは教育・整理のための経験的な重み付けで、検証された予測モデルではありません。

## 主な参考
- Blumenfeld H. *Neuroanatomy through Clinical Cases*. 3rd ed. 2021.
- Brazis PW, Masdeu JC, Biller J. *Localization in Clinical Neurology*. 8th ed. 2021.
- Campbell WW, Barohn RJ. *DeJong's The Neurologic Examination*. 8th ed. 2019.

## 注意
臨床判断の補助であり、最終判断は医師が行ってください。入力内容は端末外に送信・保存されません。
