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

## 半径と集計

公開プレビューでは、下記の0.5基礎半径を0.70倍してからツリー座標に換算する。1.0パッチの効果半径30%減は直線距離に1回適用する。小半径は840、英雄の悲劇は1260になる。虚空より来たると制御された変質は個別名が原文にないため、遠隔割り振りにも同じ変更が及ぶと仮定した。環帯は内外の半径をともに縮め、描画、割り振り、征服範囲の集計に同じ境界を使う。分裂した人格には半径判定がない。将来1.0の実測半径を採用するときは、0.5基準からの換算を置き換える。[GGG公式1.0パッチノート](https://pathofexile2.com/community/post/683)

0.5版のジュエル半径は基礎値の1.2倍をGGG座標で描画する。ソケットでは通常の4段階と制御された変質の8環帯の内外周、キーストーンでは小半径を確認できる。中央に移したアセンダンシーは通常ツリーと別に描画し、ジュエルの対象から外す。[半径定義](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/85a2b8dbe5b4cfe7b9cd13f5b0e7bf61b64f3326/src/Modules/Data.lua) · [距離倍率](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/85a2b8dbe5b4cfe7b9cd13f5b0e7bf61b64f3326/src/Data/Misc.lua)

ステータス欄は取得したパッシブの効果一覧。単一数値の加算効果は同文の値を合計する。複合効果や条件付き効果は文と取得数で示す。英雄の悲劇は征服範囲を示し、シード・指導者依存の変換は集計から除く。制御された変質の耐性ロールは入力対象外。[分裂した人格](https://poe2db.tw/jp/Split_Personality) · [英雄の悲劇](https://poe2db.tw/jp/Heroic_Tragedy) · [虚空より来たる](https://poe2db.tw/jp/From_Nothing) · [制御された変質](https://poe2db.tw/jp/Controlled_Metamorphosis)
