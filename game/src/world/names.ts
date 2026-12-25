// Invented names. Ring names are put together from common Japanese words for nature.

import type { Luck } from "./luck.ts";

const FIRST = `Asagiri Ayame Botan Fubuki Fukaba Fuyu Gin Hagane Hiiragi Hinoki Hotaru Ibuki
  Ikazuchi Inazuma Isaribi Ishi Isogai Iwao Kaede Kagami Kaminari Kamome Kashiwa
  Kasumi Kawara Kawase Kazan Keyaki Kirin Kiso Kochi Kogane Koke Kozue Kuma Kumo
  Kurogane Kusa Makoto Matsuba Michi Midori Minato Mineo Misaki Mizu Momiji
  Nagare Nagi Natane Natsu Nobori Nowaki Oboro Okami Raimei Rengyo Rindo Ruri Sango
  Sasa Sazanami Sekirei Shigure Shiosai Shirogane Shizuku Sora Suisen Suzume
  Tachibana Tagoto Taiga Takibi Tanima Tategami Tetsu Tsubame Tsubasa Tsukimi Tsurugi
  Umibe Uzushio Yamabiko Yamase Yanagi Yoake Yukige Yuyake`.split(/\s+/);
const LAST = `arashi gawa hana hibiki iwa kaze maru mine mori nada nami nishiki nohana nokaze
  nosato noumi noyama ryu sato shima shio taki tani tora tsuki umi yama zaka zakura`.split(/\s+/);
const HOUSE = `Aokusa Asamori Fukagawa Fujimi Hanazono Hatakeda Higurashi Hirose Hoshikawa Ichinose
  Inaba Ishibashi Iwakiri Kadowaki Kaneda Kashima Katagiri Kawabe Kazahaya Kitahama Kobashi
  Komatsu Kuroiwa Kusakabe Maruoka Matsugae Minakami Mitsui Miyazono Mizuhara Morikawa Nagatani
  Nakahara Natsume Nishimori Ogawara Okazaki Sakaguchi Sasaki Sawamura Shibata Shimizu Shiraishi
  Sugimoto Takamine Tamaki Tanigawa Terashima Tokunaga Tsukamoto Uchida Umezawa Wakabayashi
  Yamanobe Yokota`.split(/\s+/);

/** A ring name that is not among those in use. */
export function ringName(inUse: ReadonlySet<string>, luck: Luck): string {
  const most = FIRST.length * LAST.length;
  if (inUse.size >= most) throw new Error(`All ${most} ring names are in use`);
  for (;;) {
    const name = FIRST[luck.below(FIRST.length)] + LAST[luck.below(LAST.length)];
    if (!inUse.has(name)) return name;
  }
}

/** Different names for a number of stables. */
export function stableNames(count: number, luck: Luck): string[] {
  if (count > HOUSE.length) throw new Error(`There are only ${HOUSE.length} names for stables`);
  return luck.shuffled(HOUSE).slice(0, count);
}
