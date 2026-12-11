# 公式スキルツリーを更新する

ガイドのルートで次のコマンドを実行する。Git、Python 3.9以上、検証用のNode.js 22以上を使用する。

```sh
python tools/build_tree.py
node tools/test_tree.mjs
python -m http.server 8000
```

`http://localhost:8000/#tree` を開く。生成器はGGGのmainを浅くクローンし、取得したコミットのバージョン、ノード、接続、クラス別の差し替え、座標、スプライト、タブの版表示を一緒に更新する。前回と一致する英語の名称・効果文には対訳を再利用する。新しい原文は英語で表示でき、未訳の一覧が生成時に出る。1.0でエクスポートの構造やジュエルの仕様が変わったら、生成結果と半径・割り振りテストを確認する。

日本語データが利用できる場合は、対象バージョンの日英JSONをダウンロードし、次のように指定する。手訳は `tools/tree-ja.json` で管理する。

```sh
python tools/build_tree.py --locales data_us.json data_jp.json
```

初回に公開した0.5.5を再生成する場合の公式コミットは `bd87e6512c92b868542eddfb1ba4ea8b6dc2da36`。そのコミットをチェックアウトし、下記の対訳を指定する。対訳原本のSHA-256は生成したJSONの `localeHashes` に英語、日本語の順で記録する。

```sh
python tools/build_tree.py ../poe2-skilltree-export --locales data_us.json data_jp.json
```

[公式エクスポート](https://github.com/grindinggear/poe2-skilltree-export) · [0.5英語](https://poe2db.tw/data/passive-skill-tree/4.5/data_us.json) · [0.5日本語](https://poe2db.tw/data/passive-skill-tree/4.5/data_jp.json)

配信対象は `index.html` と `tree/`。検証した変更をこのガイドの `main` に反映するとGitHub Pagesが公開する。

1.0系の「【新規】」は公式0.5.5を固定の比較元にして生成する。名称・種別・効果を通常ノードと差し替えノードの両方で照合し、同じ名前でも新旧の効果が併存するノードを区別する。検索結果とマップの強調は選択中のクラス・アセンダンシーに従う。

## 半径と集計

1.0版では[公式パッチノート](https://pathofexile2.com/community/post/683)の30%縮小を通常半径と環帯に適用し、座標への換算には従来の1.2倍を使う。ソケットでは通常の4段階と制御された変質の8環帯の内外周、キーストーンでは小半径を確認できる。中央に移したアセンダンシーは通常ツリーと別に描画し、ジュエルの対象から外す。[半径定義](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/85a2b8dbe5b4cfe7b9cd13f5b0e7bf61b64f3326/src/Modules/Data.lua) · [距離倍率](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/85a2b8dbe5b4cfe7b9cd13f5b0e7bf61b64f3326/src/Data/Misc.lua)

ステータス欄は取得したパッシブの効果一覧。単一数値の加算効果は同文の値を合計する。複合効果や条件付き効果は文と取得数で示す。制御された変質の耐性ロールは入力対象外。[分裂した人格](https://poe2db.tw/jp/Split_Personality) · [虚空より来たる](https://poe2db.tw/jp/From_Nothing) · [制御された変質](https://poe2db.tw/jp/Controlled_Metamorphosis)
