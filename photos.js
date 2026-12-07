const commons = "https://commons.wikimedia.org/wiki/File:";
const thumbs = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
const shareAlike = "https://creativecommons.org/licenses/by-sa/4.0/";

function photo(folder, filename, alt, credit, license = shareAlike) {
  return {
    src: thumbs + folder + "/" + filename + "/960px-" + filename,
    source: commons + filename, alt, credit, license
  };
}

export const photos = {
  drivers: photo("3/31", "Bus_stop_of_Hsinchu_Train_Station_%28%E4%B8%AD%E6%AD%A3%E8%B7%AF%E8%B5%B7%E9%BB%9E%E7%AB%99%E5%80%99%E8%BB%8A%E8%99%95%29.jpg", "新竹車站附近公車候車處與停靠的客運車輛", "T Gordon Cheng"),
  "marine-debris": photo("f/f3", "Green-sea-turtle.jpg", "一隻在水中游動的綠蠵龜", "David Vogel／USFWS", null),
  "food-waste": photo("4/40", "A_Rousong_Onigiri_by_FamilyMart_Taiwan_20210428_02.jpg", "台灣全家超商販售的肉鬆御飯糰", "Lokseng01")
};

export function photoFigure(article, className = "", destination = "") {
  const photo = photos[article.id];
  const figure = document.createElement("figure");
  figure.className = "topic-photo " + className;
  const frame = document.createElement("div");
  const img = document.createElement("img");
  img.src = photo.src;
  img.alt = photo.alt;
  img.width = 960;
  img.height = 640;
  img.loading = "lazy";
  img.decoding = "async";
  frame.className = "photo-frame";
  if (destination) {
    const coverLink = document.createElement("a");
    coverLink.href = destination;
    coverLink.className = "photo-link";
    coverLink.append(img);
    frame.append(coverLink);
  } else frame.append(img);
  const caption = document.createElement("figcaption");
  caption.append("主題示意照 · ");
  const source = document.createElement("a");
  source.href = photo.source;
  source.textContent = photo.credit + "／Wikimedia Commons";
  caption.append(source);
  if (photo.license) {
    const license = document.createElement("a");
    license.href = photo.license;
    license.textContent = "CC BY-SA 4.0";
    caption.append(" · ", license, " · 版面裁切");
  } else caption.append(" · 公共領域");
  figure.append(frame, caption);
  return figure;
}
