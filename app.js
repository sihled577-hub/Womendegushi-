/* 我們的故事 — front-end wizard. */
(function () {
  "use strict";

  var MAX_PHOTOS = 3;
  var MAX_PHOTO_SIDE = 1280;
  var MAX_TOTAL_BYTES = 3.5 * 1024 * 1024;
  var TOTAL_STEPS = 8;

  var SCENE_TITLES = {
    fireplace: "壁爐旁",
    snow: "雪中的小鎮",
    tree: "聖誕早晨",
    workshop: "聖誕老人的工坊",
  };

  var SAMPLE_VIDEOS = {
    fireplace: {
      title: "壁爐旁",
      src: "/examples/fireplace.mp4",
      poster: "/examples/fireplace.jpg",
    },
    snow: {
      title: "雪中的小鎮",
      src: "/examples/snow.mp4",
      poster: "/examples/snow.jpg",
    },
  };

  var STAGE_TEXT = {
    starting: "正在製作影片…",
    queued: "正在排隊製作…",
    filming: "正在拍攝你選的場景…",
    finishing: "正在做最後的修飾…",
  };

  var TIPS = [
    "影片完成後，會自動顯示在這裡。",
    "你的照片只會用來製作這段影片。",
    "影片完成後，記得打開聲音，聽聽影片中的祝福。",
    "你可以下載影片，再用手機傳給家人。",
  ];

  var APP_USER_ID_KEY = "ourstory.appUserId";

  var state = {
    step: 1,
    photos: [],
    jobId: null,
    narration: "",
    pollTimer: null,
    tipTimer: null,
    pollFailures: 0,
    startedAt: 0,
    submitting: false,
    credits: 0,
  };

  var payments = {
    config: null,
    loading: null,
    sdkLoading: null,
    buttonsRendered: false,
    creditsPerPurchase: 1,
  };

  var AUTOPLAY_SPEED = 30;

  var carousel = {
    frame: null,
    lastTime: 0,
    paused: true,
    hovering: false,
    focused: false,
  };

  var reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  var el = {
    card: document.getElementById("card"),
    wizard: document.getElementById("wizard"),
    paywall: document.getElementById("paywall"),
    generating: document.getElementById("generating"),
    result: document.getElementById("result"),
    failure: document.getElementById("failure"),
    form: document.getElementById("form"),
    steps: Array.prototype.slice.call(document.querySelectorAll(".step")),
    progressLabel: document.getElementById("progressLabel"),
    progressFill: document.getElementById("progressFill"),
    progressTrack: document.querySelector(".progress-track"),
    samplePlayer: document.getElementById("samplePlayer"),
    sampleSwitch: document.getElementById("sampleSwitch"),
    backBtn: document.getElementById("backBtn"),
    nextBtn: document.getElementById("nextBtn"),
    recipientGrid: document.getElementById("recipientGrid"),
    occasionGrid: document.getElementById("occasionGrid"),
    recipientPickError: document.getElementById("recipientPickError"),
    sceneGrid: document.getElementById("sceneGrid"),
    photoInput: document.getElementById("photoInput"),
    photoBtn: document.getElementById("photoBtn"),
    photoBtnText: document.getElementById("photoBtnText"),
    photoList: document.getElementById("photoList"),
    photoError: document.getElementById("photoError"),
    photoHint: document.getElementById("photoHint"),
    summaryRecipient: document.getElementById("summaryRecipient"),
    summaryOccasion: document.getElementById("summaryOccasion"),
    summaryScene: document.getElementById("summaryScene"),
    summaryStyle: document.getElementById("summaryStyle"),
    summaryTogether: document.getElementById("summaryTogether"),
    summaryWords: document.getElementById("summaryWords"),
    summaryPhotos: document.getElementById("summaryPhotos"),
    paywallPrice: document.getElementById("paywallPrice"),
    paywallPlanTitle: document.getElementById("paywallPlanTitle"),
    paywallError: document.getElementById("paywallError"),
    paypalButtons: document.getElementById("paypalButtons"),
    paypalLoading: document.getElementById("paypalLoading"),
    payRetryBtn: document.getElementById("payRetryBtn"),
    paywallBackBtn: document.getElementById("paywallBackBtn"),
    restoreCodeValue: document.getElementById("restoreCodeValue"),
    copyCodeBtn: document.getElementById("copyCodeBtn"),
    restoreCodeInput: document.getElementById("restoreCodeInput"),
    restoreBtn: document.getElementById("restoreBtn"),
    promoInput: document.getElementById("promoInput"),
    promoBtn: document.getElementById("promoBtn"),
    promoError: document.getElementById("promoError"),
    restoreError: document.getElementById("restoreError"),
    stageText: document.getElementById("stageText"),
    tipText: document.getElementById("tipText"),
    player: document.getElementById("player"),
    narrationText: document.getElementById("narrationText"),
    downloadLink: document.getElementById("downloadLink"),
    failureText: document.getElementById("failureText"),
    retryBtn: document.getElementById("retryBtn"),
    restartBtn: document.getElementById("restartBtn"),
    startOverBtn: document.getElementById("startOverBtn"),
    sceneCarousel: document.querySelector(".scene-carousel"),
    carouselTrack: document.getElementById("carouselTrack"),
    carouselPrev: document.getElementById("carouselPrev"),
    carouselNext: document.getElementById("carouselNext"),
    carouselToggle: document.getElementById("carouselToggle"),
  };

  /* ---------------- screens and steps ---------------- */

  function showScreen(name) {
    el.wizard.hidden = name !== "wizard";
    el.paywall.hidden = name !== "paywall";
    el.generating.hidden = name !== "generating";
    el.result.hidden = name !== "result";
    el.failure.hidden = name !== "failure";

    if (name !== "wizard") el.card.classList.remove("is-cover");
    if (name !== "generating") stopTips();

    var heading =
      name === "paywall"
        ? document.getElementById("paywallTitle")
        : name === "generating"
        ? document.getElementById("generatingTitle")
        : name === "result"
          ? document.getElementById("resultTitle")
          : name === "failure"
            ? document.getElementById("failureTitle")
            : null;

    if (heading) heading.focus();
  }

  function updateStep(step, options) {
    state.step = Math.min(Math.max(step, 1), TOTAL_STEPS);

    el.steps.forEach(function (section) {
      section.hidden = Number(section.getAttribute("data-step")) !== state.step;
    });

    el.sceneCarousel.hidden = state.step !== 1;

    el.progressLabel.textContent =
      "第 " + state.step + " 步，共 " + TOTAL_STEPS + " 步";
    el.progressFill.style.width = (state.step / TOTAL_STEPS) * 100 + "%";
    el.progressTrack.setAttribute("aria-valuenow", String(state.step));

    el.backBtn.hidden = state.step === 1;
    el.nextBtn.textContent =
      state.step === TOTAL_STEPS ? "製作我的影片" : "下一步";

    if (state.step === TOTAL_STEPS) fillSummary();

    var heading = el.steps[state.step - 1].querySelector("h1");
    if (heading && (!options || options.focus !== false)) heading.focus();

    if (state.step === 1) updateCarousel();
    syncCarouselAutoplay();
  }

  function fillSummary() {
    var scene = document.querySelector('input[name="scene"]:checked');
    var recipient = document.querySelector('input[name="recipient"]:checked');
    var occasion = document.querySelector('input[name="occasion"]:checked');

    el.summaryRecipient.textContent = inputTitle(recipient) || "—";
    el.summaryOccasion.textContent = inputTitle(occasion) || "—";
    el.summaryScene.textContent = scene ? SCENE_TITLES[scene.value] : "尚未選擇";
    fillSummaryDetails(el.summaryStyle, [
      { label: "稱呼", value: selectedTitle("address") },
      { label: "感覺", value: selectedTitle("tone") },
      { label: "在你心裡", value: selectedTitle("personality") },
    ]);
    fillSummaryDetails(el.summaryTogether, [
      { label: "常一起", value: selectedTitle("moment") },
      { label: "小傳統", value: selectedTitle("tradition") },
      { label: "回憶的地方", value: selectedTitle("place") },
    ]);
    fillSummaryDetails(el.summaryWords, [
      { label: "謝謝", value: selectedTitle("thanks") },
      { label: "祝福", value: selectedTitle("wish") },
      { label: "結尾", value: selectedTitle("ending") },
    ]);
    el.summaryPhotos.textContent =
      state.photos.length === 0 ? "—" : state.photos.length + " 張";
  }

  function fillSummaryDetails(target, items) {
    var filled = items.filter(function (item) {
      return item.value;
    });

    target.textContent = "";

    if (filled.length === 0) {
      target.textContent = "—";
      return;
    }

    filled.forEach(function (item, index) {
      if (index > 0) target.appendChild(document.createElement("br"));

      var label = document.createElement("span");
      label.className = "summary-note-label";
      label.textContent = item.label + "：";

      target.appendChild(label);
      target.appendChild(document.createTextNode(item.value));
    });
  }

  function inputTitle(input) {
    if (!input) return "";
    var card = input.closest(".picker-card, .choice-card");
    var title = card && card.querySelector(".picker-title, .choice-title");
    return title ? title.textContent.trim() : "";
  }

  function selectedTitle(name) {
    return inputTitle(
      document.querySelector('input[name="' + name + '"]:checked')
    );
  }

  /* ---------------- validation ---------------- */

  function validateStepOne() {
    var picked = el.recipientGrid.querySelector('input[name="recipient"]:checked');

    if (!picked) {
      el.recipientPickError.textContent = "請先選一個，我們才知道這段影片要送給誰。";
      el.recipientPickError.hidden = false;
      var first = el.recipientGrid.querySelector('input[name="recipient"]');
      if (first) first.focus();
      return false;
    }

    el.recipientPickError.hidden = true;
    return true;
  }

  function choiceValue(name) {
    var picked = document.querySelector('input[name="' + name + '"]:checked');
    return picked ? picked.value : "";
  }

  function syncChoiceCards(group) {
    var groups = group
      ? [group]
      : Array.prototype.slice.call(document.querySelectorAll(".choice-group"));

    groups.forEach(function (choiceGroup) {
      var inputs = choiceGroup.querySelectorAll('input[type="radio"]');
      Array.prototype.forEach.call(inputs, function (input) {
        var card = input.closest(".choice-card");
        if (card) card.classList.toggle("selected", input.checked);
      });
    });
  }

  /* ---------------- photos ---------------- */

  function setPhotoError(message) {
    if (!message) {
      el.photoError.hidden = true;
      el.photoError.textContent = "";
      return;
    }
    el.photoError.textContent = message;
    el.photoError.hidden = false;
  }

  function renderPhotos() {
    el.photoList.innerHTML = "";

    state.photos.forEach(function (photo, index) {
      var item = document.createElement("li");
      item.className = "photo-item";

      var img = document.createElement("img");
      img.src = photo.previewUrl;
      img.alt = "你的照片 " + (index + 1);
      item.appendChild(img);

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "photo-remove";
      remove.setAttribute("aria-label", "移除第 " + (index + 1) + " 張照片");
      remove.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
      remove.addEventListener("click", function () {
        URL.revokeObjectURL(photo.previewUrl);
        state.photos.splice(index, 1);
        renderPhotos();
      });
      item.appendChild(remove);

      el.photoList.appendChild(item);
    });

    var full = state.photos.length >= MAX_PHOTOS;
    el.photoBtn.hidden = full;
    el.photoBtnText.textContent = state.photos.length
      ? "再加一張照片"
      : "加入照片";

    el.photoHint.textContent = full
      ? "你已經加入 3 張照片，這是上限。想更換的話，請先移除一張。"
      : "最多 3 張照片。";
  }

  function loadImage(file) {
    if ("createImageBitmap" in window) {
      return createImageBitmap(file).catch(function () {
        return loadImageElement(file);
      });
    }
    return loadImageElement(file);
  }

  function loadImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("could not read image"));
      };
      img.src = url;
    });
  }

  function drawToDataUrl(image, maxSide, quality) {
    var width = image.width;
    var height = image.height;
    var scale = Math.min(1, maxSide / Math.max(width, height));

    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    var ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", quality);
  }

  function photoFromFile(file) {
    return loadImage(file).then(function (image) {
      var dataUrl = drawToDataUrl(image, MAX_PHOTO_SIDE, 0.82);

      // Keep uploads small enough for the serverless body limit.
      if (dataUrl.length * 0.75 > 1.5 * 1024 * 1024) {
        dataUrl = drawToDataUrl(image, 1024, 0.7);
      }

      return {
        previewUrl: URL.createObjectURL(file),
        dataUrl: dataUrl,
      };
    });
  }

  function handlePhotoFiles(fileList) {
    setPhotoError("");

    var files = Array.prototype.slice.call(fileList || []).filter(function (file) {
      return /^image\//.test(file.type);
    });

    if (files.length === 0) {
      setPhotoError("請選擇一張照片（JPG 或 PNG 最適合）。");
      return;
    }

    var room = MAX_PHOTOS - state.photos.length;
    if (room <= 0) return;

    var selected = files.slice(0, room);
    if (files.length > room) {
      setPhotoError(
        "最多只能加入 3 張照片，所以我們只保留了前 " + room + " 張。"
      );
    }

    Promise.all(
      selected.map(function (file) {
        return photoFromFile(file).catch(function () {
          return null;
        });
      })
    ).then(function (results) {
      var failed = false;

      results.forEach(function (photo) {
        if (!photo) {
          failed = true;
          return;
        }
        state.photos.push(photo);
      });

      if (failed) {
        setPhotoError(
          "有一張照片無法讀取，請換一張照片試試（JPG 或 PNG）。"
        );
      }

      var totalBytes = state.photos.reduce(function (sum, photo) {
        return sum + photo.dataUrl.length * 0.75;
      }, 0);

      if (totalBytes > MAX_TOTAL_BYTES) {
        setPhotoError("照片加起來太大了，請移除一張再試一次。");
      }

      renderPhotos();
    });
  }

  /* ---------------- payments ---------------- */

  function getAppUserId() {
    var saved = null;
    try {
      saved = window.localStorage.getItem(APP_USER_ID_KEY);
    } catch (err) {
      saved = null;
    }

    if (saved && /^[A-Za-z0-9_.:\-]{3,128}$/.test(saved)) return saved;

    // One id per browser, so a purchase stays unlocked after a reload.
    var id = "web_" + randomId();
    try {
      window.localStorage.setItem(APP_USER_ID_KEY, id);
    } catch (err) {
      /* storage may be blocked; the purchase then lasts for this visit */
    }
    return id;
  }

  // Short enough to type on another device, without look-alike letters.
  function randomId() {
    var alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
    var bytes;

    if (window.crypto && window.crypto.getRandomValues) {
      bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
    } else {
      bytes = [];
      for (var i = 0; i < 12; i += 1) {
        bytes.push(Math.floor(Math.random() * 256));
      }
    }

    var out = "";
    for (var j = 0; j < bytes.length; j += 1) {
      out += alphabet.charAt(bytes[j] % alphabet.length);
    }
    return out;
  }

  function rememberAppUserId(id) {
    try {
      window.localStorage.setItem(APP_USER_ID_KEY, id);
    } catch (err) {
      /* storage may be blocked; the purchase then lasts for this visit */
    }
  }

  // The id, written the way a visitor can read it out: 7K2P-9Q4R-TMZ9.
  function formatRestoreCode(id) {
    var raw = String(id || "").replace(/^web_/i, "").toUpperCase();
    return raw.replace(/(.{4})(?=.)/g, "$1-") || "—";
  }

  // Accepts 7K2P-9Q4R-TMZ9, 7k2p9q4rtmz, or web_7k2p9q4rtmz.
  function normalizeRestoreCode(value) {
    var text = String(value || "").trim();
    if (/^web[_-]/i.test(text)) text = text.replace(/^web[_-]/i, "");

    var raw = text.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (raw.length < 8 || raw.length > 40) return null;
    return "web_" + raw;
  }

  function paywallError(message) {
    var err = new Error(message);
    err.userFacing = true;
    return err;
  }

  function formatPrice(value, currency) {
    var amount = Number(value);
    if (!isFinite(amount) || amount <= 0) return "—";

    try {
      return new Intl.NumberFormat("zh-Hant-TW", {
        style: "currency",
        currency: currency,
      }).format(amount);
    } catch (err) {
      return currency + " " + value;
    }
  }

  function loadPayPalSdk(clientId, currency) {
    if (window.paypal && window.paypal.Buttons) {
      return Promise.resolve(window.paypal);
    }
    if (payments.sdkLoading) return payments.sdkLoading;

    payments.sdkLoading = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src =
        "https://www.paypal.com/sdk/js?client-id=" +
        encodeURIComponent(clientId) +
        "&currency=" +
        encodeURIComponent(currency) +
        "&intent=capture&components=buttons";
      script.onload = function () {
        if (window.paypal && window.paypal.Buttons) {
          resolve(window.paypal);
        } else {
          payments.sdkLoading = null;
          reject(
            paywallError("付款功能暫時無法使用，請檢查網路連線後再試一次。")
          );
        }
      };
      script.onerror = function () {
        payments.sdkLoading = null;
        reject(
          paywallError("付款功能暫時無法使用，請檢查網路連線後再試一次。")
        );
      };
      document.head.appendChild(script);
    });

    return payments.sdkLoading;
  }

  function setupPayments() {
    if (payments.config) return Promise.resolve(payments.config);
    if (payments.loading) return payments.loading;

    payments.loading = fetch("/api/paywall-config", { cache: "no-store" })
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        var config = result.data;
        if (!result.ok || !config || !config.ready || !config.clientId) {
          throw paywallError("付款功能尚未設定完成，請稍後再試。");
        }

        if (config.creditsPerPurchase) {
          payments.creditsPerPurchase = config.creditsPerPurchase;
        }

        return loadPayPalSdk(config.clientId, config.currency || "USD").then(
          function () {
            payments.config = config;
            return config;
          }
        );
      })
      .catch(function (err) {
        payments.loading = null;
        throw err;
      });

    return payments.loading;
  }

  // Reads the credit balance. Credits are added by the server after PayPal
  // confirms a payment (or after a promo code).
  function fetchAccount() {
    return fetch(
      "/api/account?appUserId=" + encodeURIComponent(getAppUserId()),
      { cache: "no-store" }
    )
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          throw paywallError(
            (result.data && result.data.message) ||
              "我們無法讀取你的影片額度，請再試一次。"
          );
        }

        if (result.data && result.data.creditsPerPurchase) {
          payments.creditsPerPurchase = result.data.creditsPerPurchase;
        }
        return result.data || {};
      });
  }

  function openPaywall() {
    el.paywallError.hidden = true;
    el.paywallError.textContent = "";
    el.restoreError.hidden = true;
    el.promoError.hidden = true;
    el.paywallPrice.textContent = "—";
    el.restoreCodeValue.textContent = formatRestoreCode(getAppUserId());
    el.paypalButtons.hidden = true;
    el.payRetryBtn.hidden = true;
    el.paypalLoading.hidden = false;
    el.paypalLoading.textContent = "正在載入付款方式…";

    showScreen("paywall");

    fetchAccount()
      .then(function (account) {
        state.credits = account.credits || 0;

        // A paid credit is already waiting, so no new payment is needed.
        if (state.credits > 0) {
          submitVideo();
          return null;
        }

        return setupPayments().then(showPaymentMethod);
      })
      .catch(function (err) {
        showPaywallError(err);
      });
  }

  function showPaymentMethod(config) {
    el.paywallPrice.textContent = formatPrice(config.price, config.currency);
    el.paywallPlanTitle.textContent =
      payments.creditsPerPurchase > 1
        ? "可製作 " + payments.creditsPerPurchase + " 段影片"
        : "一段專屬影片";

    if (payments.buttonsRendered) {
      el.paypalLoading.hidden = true;
      el.paypalButtons.hidden = false;
      return;
    }

    el.paypalButtons.innerHTML = "";

    window.paypal
      .Buttons({
        style: {
          layout: "vertical",
          color: "gold",
          shape: "rect",
          label: "paypal",
          height: 48,
          tagline: false,
        },
        createOrder: function () {
          el.paywallError.hidden = true;

          return fetch("/api/paypal-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ appUserId: getAppUserId() }),
          }).then(function (response) {
            return response.json().then(function (data) {
              if (!response.ok || !data || !data.id) {
                var message =
                  (data && data.message) ||
                  "我們無法開始付款，請再試一次。";
                var err = paywallError(message);
                showPaywallError(err);
                throw err;
              }
              return data.id;
            });
          });
        },
        onApprove: function (data) {
          el.paywallError.hidden = true;
          el.paypalLoading.hidden = false;
          el.paypalLoading.textContent = "正在確認付款…";

          return fetch("/api/paypal-capture", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: data.orderID,
              appUserId: getAppUserId(),
            }),
          })
            .then(function (response) {
              return response.json().then(function (result) {
                return { ok: response.ok, data: result };
              });
            })
            .then(function (result) {
              if (!result.ok) {
                throw paywallError(
                  (result.data && result.data.message) ||
                    "我們無法確認付款，請稍後再試一次。"
                );
              }

              state.credits = result.data.credits || 0;
              submitVideo();
            })
            .catch(function (err) {
              el.paypalLoading.hidden = true;
              showPaywallError(err);
            });
        },
        onCancel: function () {
          // Buyer closed the PayPal window. Nothing was charged.
        },
        onError: function (err) {
          console.error("[paywall] paypal error", err);
          showPaywallError(err && err.userFacing ? err : null);
        },
      })
      .render(el.paypalButtons)
      .then(function () {
        payments.buttonsRendered = true;
        el.paypalLoading.hidden = true;
        el.paypalButtons.hidden = false;
      })
      .catch(function (err) {
        showPaywallError(err);
      });
  }

  function showRestoreError(message) {
    el.restoreError.textContent = message;
    el.restoreError.hidden = false;
  }

  // Type the code from another device to get its credits back.
  function restoreAccount() {
    var previous = getAppUserId();
    var id = normalizeRestoreCode(el.restoreCodeInput.value);
    el.restoreError.hidden = true;

    if (!id) {
      showRestoreError("這組還原碼看起來不對，請再檢查一次。");
      return;
    }

    el.restoreBtn.disabled = true;
    el.restoreBtn.textContent = "正在取回…";

    rememberAppUserId(id);
    fetchAccount()
      .then(function (account) {
        if (!account.credits) {
          throw paywallError(
            "這組還原碼沒有可用的影片額度。請確認號碼，或先完成付款。"
          );
        }

        el.restoreCodeValue.textContent = formatRestoreCode(id);
        el.restoreCodeInput.value = "";
        submitVideo();
      })
      .catch(function (err) {
        rememberAppUserId(previous);
        showRestoreError(
          err && err.userFacing
            ? err.message
            : "我們無法取回這個帳號，請再試一次。"
        );
      })
      .then(function () {
        el.restoreBtn.disabled = false;
        el.restoreBtn.textContent = "取回額度";
      });
  }

  // A free code gives one credit. The server checks the code and remembers
  // that this account used it.
  function redeemPromo() {
    var code = el.promoInput.value.trim().toUpperCase();
    el.promoError.hidden = true;

    if (!code) {
      el.promoError.textContent = "請輸入優惠碼。";
      el.promoError.hidden = false;
      return;
    }

    el.promoBtn.disabled = true;
    el.promoBtn.textContent = "正在兌換…";

    fetch("/api/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appUserId: getAppUserId(), code: code }),
    })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) {
            throw paywallError(
              data && data.message
                ? data.message
                : "我們無法使用這個優惠碼，請再試一次。"
            );
          }
          return data;
        });
      })
      .then(function (data) {
        state.credits = data.credits || 0;
        el.promoInput.value = "";
        submitVideo();
      })
      .catch(function (err) {
        el.promoError.textContent =
          err && err.userFacing
            ? err.message
            : "我們無法使用這個優惠碼，請再試一次。";
        el.promoError.hidden = false;
      })
      .then(function () {
        el.promoBtn.disabled = false;
        el.promoBtn.textContent = "兌換";
      });
  }

  function showPaywallError(err) {
    if (err) console.error("[paywall]", err);

    el.paywallError.textContent =
      err && err.userFacing
        ? err.message
        : "我們無法完成付款，請再試一次。";
    el.paywallError.hidden = false;
    el.paypalLoading.hidden = true;

    if (!payments.buttonsRendered) {
      el.payRetryBtn.hidden = false;
    }
  }

  /* ---------------- generating ---------------- */

  function startTips() {
    stopTips();
    var index = 0;
    el.tipText.textContent = TIPS[0];
    state.tipTimer = window.setInterval(function () {
      index = (index + 1) % TIPS.length;
      el.tipText.textContent = TIPS[index];
    }, 11000);
  }

  function stopTips() {
    if (state.tipTimer) {
      window.clearInterval(state.tipTimer);
      state.tipTimer = null;
    }
  }

  function schedulePoll(delay) {
    window.clearTimeout(state.pollTimer);
    state.pollTimer = window.setTimeout(poll, delay);
  }

  function poll() {
    if (!state.jobId) return;

    fetch("/api/video-status?id=" + encodeURIComponent(state.jobId))
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          var apiError = new Error(
            (result.data && result.data.message) ||
              "我們無法查看你的影片。"
          );
          apiError.userFacing = true;
          throw apiError;
        }

        state.pollFailures = 0;
        var data = result.data;

        if (data.status === "done" && data.videoUrl) {
          showResult(data.videoUrl);
          return;
        }

        if (data.status === "error") {
          showFailure(data.message || "這次無法完成你的影片。");
          return;
        }

        el.stageText.textContent = STAGE_TEXT[data.stage] || STAGE_TEXT.starting;

        if (Date.now() - state.startedAt > 20 * 60 * 1000) {
          showFailure(
            "製作時間比平常久很多，請過幾分鐘再試一次。"
          );
          return;
        }

        schedulePoll(4000);
      })
      .catch(function (err) {
        state.pollFailures += 1;

        if (state.pollFailures >= 6) {
          showFailure(
            err && err.userFacing
              ? err.message
              : "製作影片時連線中斷，請再試一次。"
          );
          return;
        }

        el.stageText.textContent = "仍在製作中…";
        schedulePoll(5000);
      });
  }

  function submitVideo() {
    if (state.submitting) return;

    var totalBytes = state.photos.reduce(function (sum, photo) {
      return sum + photo.dataUrl.length * 0.75;
    }, 0);

    if (totalBytes > MAX_TOTAL_BYTES) {
      showScreen("wizard");
      updateStep(7);
      setPhotoError("照片加起來太大了，請移除一張再試一次。");
      return;
    }

    state.submitting = true;

    el.nextBtn.disabled = true;
    el.nextBtn.textContent = "準備中…";

    var payload = {
      appUserId: getAppUserId(),
      recipient:
        (document.querySelector('input[name="recipient"]:checked') || {})
          .value || "other",
      occasion:
        (document.querySelector('input[name="occasion"]:checked') || {})
          .value || "christmas",
      scene:
        (document.querySelector('input[name="scene"]:checked') || {}).value ||
        "fireplace",
      address: choiceValue("address"),
      tone: choiceValue("tone"),
      personality: choiceValue("personality"),
      moment: choiceValue("moment"),
      tradition: choiceValue("tradition"),
      place: choiceValue("place"),
      thanks: choiceValue("thanks"),
      wish: choiceValue("wish"),
      ending: choiceValue("ending"),
      photos: state.photos.map(function (photo) {
        return photo.dataUrl;
      }),
    };

    showScreen("generating");
    el.stageText.textContent = STAGE_TEXT.starting;
    startTips();

    fetch("/api/create-video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok || !result.data.id) {
          var apiError = new Error(
            (result.data && result.data.message) ||
              "我們無法開始製作你的影片，請再試一次。"
          );
          apiError.userFacing = true;
          throw apiError;
        }

        state.jobId = result.data.id;
        state.narration = result.data.narration || "";
        state.startedAt = Date.now();
        state.pollFailures = 0;
        schedulePoll(3000);
      })
      .catch(function (err) {
        showFailure(
          err && err.userFacing
            ? err.message
            : "我們無法開始製作影片，請檢查網路連線後再試一次。"
        );
      })
      .then(function () {
        state.submitting = false;
        el.nextBtn.disabled = false;
        el.nextBtn.textContent =
          state.step === TOTAL_STEPS ? "製作我的影片" : "下一步";
      });
  }

  /* ---------------- results ---------------- */

  function showResult(videoUrl) {
    window.clearTimeout(state.pollTimer);
    stopTips();

    el.player.src = videoUrl;
    el.downloadLink.href = "/api/download?id=" + encodeURIComponent(state.jobId);

    if (state.narration) {
      el.narrationText.textContent = "影片中的旁白：「" + state.narration + "」";
      el.narrationText.hidden = false;
    } else {
      el.narrationText.hidden = true;
    }

    showScreen("result");
  }

  function showFailure(message) {
    window.clearTimeout(state.pollTimer);
    stopTips();

    el.failureText.textContent =
      message || "出了點問題，請再試一次。";
    showScreen("failure");
  }

  function startOver() {
    window.clearTimeout(state.pollTimer);
    stopTips();

    state.photos.forEach(function (photo) {
      URL.revokeObjectURL(photo.previewUrl);
    });
    state.photos = [];
    state.jobId = null;
    state.narration = "";
    state.pollFailures = 0;
    el.narrationText.hidden = true;
    el.narrationText.textContent = "";

    renderPhotos();
    el.form.reset();
    el.recipientPickError.hidden = true;
    syncChoiceCards();
    setPhotoError("");
    el.player.removeAttribute("src");
    el.player.load();

    selectScene("fireplace");
    selectPicker(el.recipientGrid);
    selectPicker(el.occasionGrid);
    showScreen("wizard");
    updateStep(1);
  }

  /* ---------------- events ---------------- */

  function selectScene(value) {
    var inputs = el.sceneGrid.querySelectorAll('input[name="scene"]');
    Array.prototype.forEach.call(inputs, function (input) {
      var card = input.closest(".scene-card");
      if (card) card.classList.toggle("selected", input.value === value);
    });
  }

  function selectPicker(grid) {
    var inputs = grid.querySelectorAll('input');
    Array.prototype.forEach.call(inputs, function (input) {
      var card = input.closest(".picker-card");
      if (card) card.classList.toggle("selected", input.checked);
    });
  }

  function selectSample(value) {
    var sample = SAMPLE_VIDEOS[value];
    if (!sample || !el.samplePlayer) return;

    el.samplePlayer.pause();
    el.samplePlayer.src = sample.src;
    el.samplePlayer.poster = sample.poster;
    el.samplePlayer.setAttribute("aria-label", "範例影片：" + sample.title);
    el.samplePlayer.load();

    var buttons = el.sampleSwitch.querySelectorAll(".sample-option");
    Array.prototype.forEach.call(buttons, function (button) {
      var active = button.getAttribute("data-sample") === value;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  /* ---------------- carousel ---------------- */

  function carouselStepSize() {
    if (!el.carouselTrack) return 0;

    var slide = el.carouselTrack.querySelector(".carousel-slide");
    if (!slide) return 0;

    var styles = window.getComputedStyle(el.carouselTrack);
    var gap = parseFloat(styles.columnGap || styles.gap) || 0;
    return slide.getBoundingClientRect().width + gap;
  }

  function updateCarousel() {
    if (!el.carouselTrack || !el.carouselPrev || !el.carouselNext) return;

    var max = el.carouselTrack.scrollWidth - el.carouselTrack.clientWidth;
    el.carouselPrev.disabled = el.carouselTrack.scrollLeft <= 1;
    el.carouselNext.disabled =
      max <= 1 || el.carouselTrack.scrollLeft >= max - 1;
  }

  function scrollCarousel(direction) {
    if (!el.carouselTrack) return;

    var amount = carouselStepSize();
    if (!amount) return;

    el.carouselTrack.scrollBy({
      left: direction * amount,
      behavior: reduceMotionQuery.matches ? "auto" : "smooth",
    });
  }

  function carouselCycleWidth() {
    if (!el.carouselTrack) return 0;

    var count = Number(el.carouselTrack.getAttribute("data-count")) || 0;
    return count * carouselStepSize();
  }

  function setupCarouselLoop() {
    if (
      !el.carouselTrack ||
      el.carouselTrack.getAttribute("data-loop") === "true"
    ) {
      return;
    }

    var slides = Array.prototype.slice.call(el.carouselTrack.children);
    if (slides.length < 2) return;

    el.carouselTrack.setAttribute("data-count", String(slides.length));
    slides.forEach(function (slide) {
      var clone = slide.cloneNode(true);
      clone.classList.add("is-clone");
      clone.setAttribute("aria-hidden", "true");
      el.carouselTrack.appendChild(clone);
    });
    el.carouselTrack.setAttribute("data-loop", "true");
  }

  function stepCarousel(now) {
    carousel.frame = null;
    if (!shouldAutoplayCarousel()) return;

    var track = el.carouselTrack;
    var cycle = carouselCycleWidth();
    if (!track || cycle <= 0) return;

    var elapsed = Math.min((now - carousel.lastTime) / 1000, 0.1);
    carousel.lastTime = now;

    var next = track.scrollLeft + AUTOPLAY_SPEED * elapsed;
    if (next >= cycle) next %= cycle;
    track.scrollLeft = next;

    carousel.frame = window.requestAnimationFrame(stepCarousel);
  }

  function shouldAutoplayCarousel() {
    return (
      !reduceMotionQuery.matches &&
      !carousel.paused &&
      !carousel.hovering &&
      !carousel.focused &&
      !document.hidden &&
      state.step === 1 &&
      !el.wizard.hidden
    );
  }

  function updateCarouselToggle() {
    if (!el.carouselToggle) return;

    el.carouselToggle.hidden = reduceMotionQuery.matches;
    el.carouselToggle.classList.toggle("is-paused", carousel.paused);
    el.carouselToggle.setAttribute(
      "aria-label",
      carousel.paused ? "自動播放" : "暫停自動播放",
    );
    el.carouselToggle.title = carousel.paused
      ? "自動播放"
      : "暫停自動播放";
  }

  function stopCarouselAutoplay() {
    if (carousel.frame === null) return;
    window.cancelAnimationFrame(carousel.frame);
    carousel.frame = null;
  }

  function syncCarouselAutoplay() {
    updateCarouselToggle();
    stopCarouselAutoplay();

    if (!shouldAutoplayCarousel()) return;

    carousel.lastTime = window.performance.now();
    carousel.frame = window.requestAnimationFrame(stepCarousel);
  }

  el.form.addEventListener("submit", function (event) {
    event.preventDefault();

    if (state.step === 1 && !validateStepOne()) return;

    if (state.step < TOTAL_STEPS) {
      updateStep(state.step + 1);
      return;
    }

    openPaywall();
  });

  el.payRetryBtn.addEventListener("click", openPaywall);

  el.restoreBtn.addEventListener("click", restoreAccount);

  el.promoBtn.addEventListener("click", redeemPromo);

  el.promoInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      redeemPromo();
    }
  });

  el.restoreCodeInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      restoreAccount();
    }
  });

  el.copyCodeBtn.addEventListener("click", function () {
    var code = el.restoreCodeValue.textContent;
    if (!code || code === "—") return;

    var done = function () {
      el.copyCodeBtn.textContent = "已複製";
      window.setTimeout(function () {
        el.copyCodeBtn.textContent = "複製";
      }, 2000);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, function () {});
      return;
    }

    done();
  });

  el.paywallBackBtn.addEventListener("click", function () {
    showScreen("wizard");
    updateStep(TOTAL_STEPS);
  });

  el.backBtn.addEventListener("click", function () {
    updateStep(state.step - 1);
  });

  el.form.addEventListener("change", function (event) {
    var card = event.target.closest(".choice-card");
    if (!card) return;
    syncChoiceCards(card.closest(".choice-group"));
  });

  el.sceneGrid.addEventListener("change", function (event) {
    if (event.target && event.target.name === "scene") {
      selectScene(event.target.value);
    }
  });

  el.recipientGrid.addEventListener("change", function (event) {
    if (event.target && event.target.name === "recipient") {
      el.recipientPickError.hidden = true;
      selectPicker(el.recipientGrid);
    }
  });

  el.occasionGrid.addEventListener("change", function (event) {
    if (event.target && event.target.name === "occasion") {
      selectPicker(el.occasionGrid);
    }
  });

  el.sampleSwitch.addEventListener("click", function (event) {
    var button = event.target.closest(".sample-option");
    if (!button) return;
    selectSample(button.getAttribute("data-sample"));
  });

  el.carouselPrev.addEventListener("click", function () {
    scrollCarousel(-1);
    syncCarouselAutoplay();
  });

  el.carouselNext.addEventListener("click", function () {
    scrollCarousel(1);
    syncCarouselAutoplay();
  });

  el.carouselToggle.addEventListener("click", function () {
    carousel.paused = !carousel.paused;
    if (!carousel.paused) {
      carousel.hovering = false;
      carousel.focused = false;
    }
    syncCarouselAutoplay();
  });

  el.sceneCarousel.addEventListener("mouseenter", function () {
    carousel.hovering = true;
    syncCarouselAutoplay();
  });

  el.sceneCarousel.addEventListener("mouseleave", function () {
    carousel.hovering = false;
    syncCarouselAutoplay();
  });

  el.carouselTrack.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "mouse") return;
    carousel.hovering = true;
    syncCarouselAutoplay();
  });

  window.addEventListener("pointerup", function (event) {
    if (event.pointerType === "mouse" || !carousel.hovering) return;
    carousel.hovering = false;
    syncCarouselAutoplay();
  });

  window.addEventListener("pointercancel", function (event) {
    if (event.pointerType === "mouse" || !carousel.hovering) return;
    carousel.hovering = false;
    syncCarouselAutoplay();
  });

  el.sceneCarousel.addEventListener("focusin", function (event) {
    carousel.focused = true;
    syncCarouselAutoplay();
  });

  el.sceneCarousel.addEventListener("focusout", function (event) {
    var next = event.relatedTarget;
    carousel.focused = Boolean(
      next && el.sceneCarousel.contains(next),
    );
    syncCarouselAutoplay();
  });

  el.carouselTrack.addEventListener("scroll", updateCarousel, {
    passive: true,
  });

  window.addEventListener("resize", updateCarousel);
  document.addEventListener("visibilitychange", syncCarouselAutoplay);
  reduceMotionQuery.addEventListener("change", syncCarouselAutoplay);

  el.photoInput.addEventListener("change", function () {
    handlePhotoFiles(el.photoInput.files);
    el.photoInput.value = "";
  });

  // The upload card is a label, so clicking opens the picker natively.
  // Add keyboard activation for Enter and Space.
  el.photoBtn.addEventListener("keydown", function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      el.photoInput.click();
    }
  });

  el.retryBtn.addEventListener("click", function () {
    showScreen("wizard");
    updateStep(TOTAL_STEPS);
  });

  el.restartBtn.addEventListener("click", startOver);
  el.startOverBtn.addEventListener("click", startOver);

  /* ---------------- init ---------------- */

  setupCarouselLoop();
  selectScene("fireplace");
  selectPicker(el.occasionGrid);
  syncChoiceCards();
  renderPhotos();
  updateStep(1, { focus: false });
})();
