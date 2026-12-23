import {tr} from './units.js';
// Width is across the body. Overall height includes the cap and hanging eye; all dimensions are in cm.
// The owner measured the largest balls at 8 cm across. Photo-based size classes and other dimensions are estimates.
export const types = {
  glitterIce: { name: tr('Голубой шар с блёстками'), color: "#9cbbd0", shape: "ball", finish: "glitter" },
  pearl: { name: tr('Серебристый матовый шар'), color: "#d4d6dd", shape: "ball", finish: "satin" },
  mirror: { name: tr('Зеркальный шар'), color: "#dbe0e8", shape: "ball", finish: "mirror" },
  champagne: { name: tr('Шар цвета шампанского'), color: "#d1c19c", shape: "ball", finish: "satin" },
  cobalt: { name: tr('Кобальтовый шар'), color: "#174ca9", shape: "ball", finish: "satin" },
  spiralPearl: { name: tr('Шар со спиралью'), color: "#d6c8d6", shape: "ribbedBall", finish: "satin" },
  ribbedPearl: { name: tr('Рифлёный жемчужный шар'), color: "#dcd0dc", shape: "ribbedBall", finish: "satin" },
  facetedStar: { name: tr('Гранёная звезда'), color: "#e1d9e2", shape: "star", finish: "satin" },
  ribbedStar: { name: tr('Рифлёная розовая звезда'), color: "#dfcdd8", shape: "ribbedStar", finish: "satin" },
  laceStar: { name: tr('Ажурная звезда'), color: "#c6cad4", shape: "openStar", finish: "glitter" },
  chromeFinial: { name: tr('Зеркальная луковка'), color: "#dce0e4", shape: "finial", finish: "mirror" },
  pinkFinial: { name: tr('Розовая луковка'), color: "#ddcbd6", shape: "finial", finish: "satin" },
  silverFinial: { name: tr('Серебристая луковка'), color: "#cfd1cf", shape: "finial", finish: "satin" },
  silverIcicle: { name: tr('Серебристая сосулька'), color: "#d1d7df", shape: "icicle", finish: "satin" },
  pinkIcicle: { name: tr('Длинная розовая сосулька'), color: "#dbbfd2", shape: "icicle", finish: "satin" },
};

// u and v are the centre of each item in the original portrait photograph.
export const inventory = [
  { id: 1, type: "glitterIce", sizeClass: "largestRound", width: 8, height: 8.8, u: 0.3281, v: 0.1523 },
  { id: 2, type: "facetedStar", width: 5, height: 5.8, u: 0.5646, v: 0.2430 },
  { id: 3, type: "ribbedStar", width: 5, height: 5.8, u: 0.4917, v: 0.2617 },
  { id: 4, type: "pearl", sizeClass: "largestRound", width: 8, height: 8.8, u: 0.3854, v: 0.2906 },
  { id: 5, type: "pearl", width: 5, height: 5.7, u: 0.6583, v: 0.2891 },
  { id: 6, type: "pinkIcicle", width: 3, height: 18, u: 0.2021, v: 0.3086 },
  { id: 7, type: "spiralPearl", width: 5, height: 5.7, u: 0.7438, v: 0.3328 },
  { id: 8, type: "glitterIce", width: 7, height: 7.8, u: 0.6531, v: 0.3422 },
  { id: 9, type: "chromeFinial", width: 5.5, height: 6, u: 0.5813, v: 0.3375 },
  { id: 10, type: "pearl", sizeClass: "largestRound", width: 8, height: 8.8, u: 0.4938, v: 0.3422 },
  { id: 11, type: "mirror", width: 5, height: 5.7, u: 0.3438, v: 0.3633 },
  { id: 12, type: "glitterIce", sizeClass: "largestRound", width: 8, height: 8.8, u: 0.2552, v: 0.3898 },
  { id: 13, type: "glitterIce", width: 7, height: 7.8, u: 0.6354, v: 0.4039 },
  { id: 14, type: "cobalt", width: 6, height: 6.8, u: 0.6979, v: 0.4094 },
  { id: 15, type: "chromeFinial", width: 5.5, height: 6, u: 0.7490, v: 0.4320 },
  { id: 16, type: "mirror", width: 5, height: 5.7, u: 0.5740, v: 0.4336 },
  { id: 17, type: "silverIcicle", width: 2.8, height: 13.5, u: 0.5021, v: 0.4328 },
  { id: 18, type: "glitterIce", width: 5, height: 5.7, u: 0.4385, v: 0.4406 },
  { id: 19, type: "glitterIce", width: 5, height: 5.7, u: 0.2667, v: 0.4578 },
  { id: 20, type: "glitterIce", width: 7, height: 7.8, u: 0.6427, v: 0.4641 },
  { id: 21, type: "pearl", width: 6, height: 6.8, u: 0.1812, v: 0.5000 },
  { id: 22, type: "glitterIce", width: 5, height: 5.7, u: 0.3927, v: 0.5094 },
  { id: 23, type: "mirror", width: 5, height: 5.7, u: 0.5563, v: 0.5102 },
  { id: 24, type: "pearl", width: 6.5, height: 7.3, u: 0.6781, v: 0.5148 },
  { id: 25, type: "ribbedPearl", width: 5.5, height: 6.3, u: 0.4646, v: 0.5195 },
  { id: 26, type: "champagne", width: 4, height: 4.6, u: 0.7802, v: 0.5227 },
  { id: 27, type: "pearl", width: 6, height: 6.8, u: 0.7427, v: 0.5305 },
  { id: 28, type: "ribbedPearl", width: 5.5, height: 6.3, u: 0.5354, v: 0.5594 },
  { id: 29, type: "glitterIce", width: 7, height: 7.8, u: 0.3563, v: 0.5672 },
  { id: 30, type: "laceStar", width: 6.5, height: 7, u: 0.6542, v: 0.5664 },
  { id: 31, type: "glitterIce", width: 6, height: 6.8, u: 0.7292, v: 0.5867 },
  { id: 32, type: "pinkFinial", width: 4.8, height: 5.6, u: 0.7792, v: 0.5938 },
  { id: 33, type: "glitterIce", width: 5, height: 5.7, u: 0.2604, v: 0.6016 },
  { id: 34, type: "silverFinial", width: 5.5, height: 6, u: 0.5917, v: 0.6031 },
  { id: 35, type: "glitterIce", width: 7, height: 7.8, u: 0.5333, v: 0.6219 },
  { id: 36, type: "pearl", width: 7, height: 7.8, u: 0.4365, v: 0.6312 },
  { id: 37, type: "ribbedStar", width: 5, height: 5.8, u: 0.6365, v: 0.6406 },
  { id: 38, type: "pearl", width: 6, height: 6.8, u: 0.7396, v: 0.6680 },
  { id: 39, type: "pearl", width: 5.5, height: 6.3, u: 0.2781, v: 0.6852 },
  { id: 40, type: "glitterIce", width: 5, height: 5.7, u: 0.5240, v: 0.6930 },
  { id: 41, type: "glitterIce", width: 7, height: 7.8, u: 0.3771, v: 0.6961 },
  { id: 42, type: "facetedStar", width: 5, height: 5.8, u: 0.6219, v: 0.6992 },
  { id: 43, type: "pearl", width: 7, height: 7.8, u: 0.4333, v: 0.7500 },
  { id: 44, type: "pearl", width: 6.5, height: 7.3, u: 0.7208, v: 0.7664 },
  { id: 45, type: "glitterIce", width: 7, height: 7.8, u: 0.5312, v: 0.7742 },
  { id: 46, type: "pearl", width: 6, height: 6.8, u: 0.6323, v: 0.7820 },
  { id: 47, type: "pearl", width: 7, height: 7.8, u: 0.4333, v: 0.8203 },
  { id: 48, type: "pearl", sizeClass: "largestRound", width: 8, height: 8.8, u: 0.2281, v: 0.8594 },
];

// Preserve each round ornament’s original body-to-hanger height ratio on independent size edits.
const roundMountRatios = new Map(inventory
  .filter(item => ['ball', 'ribbedBall'].includes(types[item.type].shape))
  .map(item => [item.id, (item.height - item.width) / item.height]));

export function mountHeight(item) {
  const ratio = (item.photoId || item.batchId) ? undefined : roundMountRatios.get(item.id);
  return ratio === undefined ? Math.min(item.height * 0.16, item.width * 0.19) : item.height * ratio;
}
