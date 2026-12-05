(function () {
  var KEY = "shinemart-cache-v2";
  var FALLBACK_SEED = [
    ["Basmati Rice", "Grains", "kg", 110, 5, 40],
    ["Toor Dal", "Pulses", "kg", 150, 5, 25],
    ["Aashirvaad Atta", "Atta & Flour", "5 kg", 275, 0, 18],
    ["Sugar", "Sugar & Salt", "kg", 48, 5, 60],
    ["Fortune Sunflower Oil", "Cooking Oil", "1 L", 145, 5, 30],
    ["Tata Tea Gold", "Tea & Coffee", "250 g", 145, 5, 14],
    ["Amul Taza Milk", "Dairy & Eggs", "500 ml", 29, 0, 24],
    ["Amul Paneer", "Dairy & Eggs", "200 g", 95, 5, 4],
    ["Onion", "Fruits & Vegetables", "kg", 35, 0, 50],
    ["Tomato Fresh", "Fruits & Vegetables", "kg", 30, 0, 3],
    ["Parle-G Biscuits", "Biscuits & Cookies", "250 g", 30, 5, 22],
    ["Colgate Strong Teeth Paste", "Oral Care", "200 g", 120, 18, 12]
  ].map(function (r, i) {
    return { id: i + 1, name: r[0], cat: r[1], unit: r[2], price: r[3], gst: r[4], qty: r[5] };
  });

  var S = { products: FALLBACK_SEED, sales: [], staff: [], nextBill: 1001, offer: "" };
  var neonConnected = false;

  try {
    var cached = localStorage.getItem(KEY);
    if (cached) {
      S = Object.assign({ staff: [] }, JSON.parse(cached));
      if (!Array.isArray(S.staff)) S.staff = [];
    }
  } catch (e) {}

  function saveCache() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }

  var $ = function (id) { return document.getElementById(id); };
  var inr = function (n) { return "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  function toast(t) {
    var el = $("toast");
    el.textContent = t;
    el.classList.add("on");
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.classList.remove("on"); }, 2200);
  }

  function setDbBadge(connected, label) {
    neonConnected = connected;
    var pill = $("dbStatus");
    pill.classList.remove("live", "local");
    pill.classList.add(connected ? "live" : "local");
    $("dbStatusText").textContent = label;
  }

  async function apiCall(action, method, body, queryParams) {
    var qs = "?action=" + encodeURIComponent(action);
    if (queryParams) {
      Object.keys(queryParams).forEach(function (k) {
        qs += "&" + encodeURIComponent(k) + "=" + encodeURIComponent(queryParams[k]);
      });
    }
    var opts = { method: method || "GET", headers: { "Content-Type": "application/json" } };
    if (body && method !== "GET") opts.body = JSON.stringify(body);
    var res = await fetch("/api/index" + qs, opts);
    var data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "API request failed");
    return data;
  }

  async function syncFromNeon() {
    try {
      var data = await apiCall("bootstrap", "GET");
      S.products = data.products || [];
      S.sales = data.sales || [];
      S.staff = data.staff || [];
      S.nextBill = data.nextBill || 1001;
      if (data.settings) {
        if (data.settings.offer) S.offer = data.settings.offer;
        if (data.settings.upiId) $("upiId").value = data.settings.upiId;
        if (data.settings.adminCred && !cred) {
          cred = data.settings.adminCred;
          try { localStorage.setItem(AK, JSON.stringify(cred)); } catch (e) {}
        }
      }
      $("offerIn").value = S.offer || DEF_OFFER;
      saveCache();
      setDbBadge(true, "Neon PostgreSQL Live");
      render();
    } catch (err) {
      console.warn("Running in local fallback mode:", err.message);
      setDbBadge(false, "Local Cache (Set DATABASE_URL)");
      render();
    }
  }

  function find(id) {
    return S.products.filter(function (p) { return p.id === id; })[0];
  }

  /* TABS */
  document.querySelectorAll("nav button").forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.tab !== "bill" && !admOK) {
        askAdmin(function () { b.click(); });
        return;
      }
      document.querySelectorAll("nav button").forEach(function (x) { x.setAttribute("aria-selected", x === b); });
      ["bill", "stock", "sales", "staff"].forEach(function (t) { $(t).hidden = t !== b.dataset.tab; });
      render();
    };
  });

  /* CATALOG & PRODUCTS */
  var cart = {}, cat = "All", LOW = 5;

  function renderCats() {
    var cats = ["All"].concat(S.products.map(function (p) { return p.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    $("cats").innerHTML = cats.map(function (c) {
      return '<button class="chip" aria-pressed="' + (c === cat) + '" data-c="' + esc(c) + '">' + esc(c) + '</button>';
    }).join("");
    $("cats").querySelectorAll(".chip").forEach(function (b) {
      b.onclick = function () { cat = b.dataset.c; renderCats(); renderProducts(); };
    });
    $("catlist").innerHTML = cats.slice(1).map(function (c) { return '<option value="' + esc(c) + '">'; }).join("");
  }

  function renderProducts() {
    var q = $("q").value.trim().toLowerCase();
    var list = S.products.filter(function (p) {
      return (cat === "All" || p.cat === cat) && (!q || p.name.toLowerCase().indexOf(q) > -1 || p.cat.toLowerCase().indexOf(q) > -1);
    });

    $("products").innerHTML = list.length ? list.map(function (p) {
      var left = p.qty - (cart[p.id] || 0);
      var stClass = p.qty <= 0 ? "out" : (left <= LOW ? "low" : "ok");
      var stLabel = p.qty <= 0 ? "Out of stock" : (left + " " + esc(p.unit) + " left");
      return '<button class="prod" data-id="' + p.id + '"' + (left <= 0 ? ' disabled' : '') + '>' +
        '<div class="prod-top">' +
          '<span class="pic" aria-hidden="true">' + icon(p) + '</span>' +
          '<div class="prod-info">' + nameHtml(p) + '</div>' +
        '</div>' +
        '<div class="prod-bottom">' +
          '<span class="price-tag mono">' + inr(p.price) + ' <small>/ ' + esc(p.unit) + '</small></span>' +
          '<span class="stock-badge ' + stClass + '">' + stLabel + '</span>' +
        '</div>' +
      '</button>';
    }).join("") : '<div class="empty">No matching products found. Clear search or add a new product.</div>';

    $("products").querySelectorAll(".prod").forEach(function (b) {
      b.onclick = function () { add(+b.dataset.id); };
    });
  }

  $("q").oninput = renderProducts;
  $("q").onkeydown = function (e) {
    if (e.key === "Enter") {
      var m = S.products.filter(function (p) { return p.name.toLowerCase().indexOf($("q").value.trim().toLowerCase()) > -1; });
      if (m.length === 1) { add(m[0].id); $("q").value = ""; renderProducts(); }
    }
  };

  /* CART & BILLING */
  function custMsg() {
    var n = $("cName").value.trim(), ph = $("cPhone").value.trim(), em = $("cMail").value.trim();
    if (!n) { $("cName").focus(); return "Enter customer full name"; }
    if (!/^\d{10}$/.test(ph)) { $("cPhone").focus(); return "Enter a valid 10-digit mobile number"; }
    if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { $("cMail").focus(); return "Enter a valid email address"; }
    return "";
  }

  function add(id) {
    var p = find(id);
    if (!p) return;
    if ((cart[id] || 0) + 1 > p.qty) {
      toast("Only " + p.qty + " " + p.unit + " of " + p.name + " available");
      return;
    }
    cart[id] = (cart[id] || 0) + 1;
    renderBill();
  }

  function setQty(id, n) {
    var p = find(id);
    if (!p) return;
    if (n <= 0) delete cart[id];
    else if (n > p.qty) { toast("Only " + p.qty + " in stock"); cart[id] = p.qty; }
    else cart[id] = n;
    renderBill();
  }

  function totals() {
    var sub = 0, gst = 0, d = Math.min(100, Math.max(0, +$("disc").value || 0)) / 100;
    Object.keys(cart).forEach(function (id) {
      var p = find(+id);
      if (!p) return;
      var line = p.price * cart[id];
      sub += line;
      gst += line * (1 - d) * p.gst / 100;
    });
    var dsc = sub * d;
    return { sub: sub, dsc: dsc, gst: gst, tot: sub - dsc + gst };
  }

  function renderBill() {
    var ids = Object.keys(cart);
    $("billNumBadge").textContent = "Invoice #" + S.nextBill;
    $("cart").innerHTML = ids.length ? ids.map(function (id) {
      var p = find(+id);
      return '<tr>' +
        '<td><strong>' + esc(p.name) + '</strong><br><small style="color:var(--mute)">' + inr(p.price) + ' / ' + esc(p.unit) + '</small></td>' +
        '<td><span class="qty"><button data-m="' + id + '" aria-label="Decrease">−</button><input type="number" value="' + cart[id] + '" min="0" data-q="' + id + '"><button data-p="' + id + '" aria-label="Increase">+</button></span></td>' +
        '<td class="mono" style="text-align:right;font-weight:700">' + inr(p.price * cart[id]) + '</td>' +
      '</tr>';
    }).join("") : '<tr><td class="empty" colspan="3">Tap any product card to add it to the invoice.</td></tr>';

    $("cart").querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { setQty(+b.dataset.m, cart[b.dataset.m] - 1); }; });
    $("cart").querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { add(+b.dataset.p); }; });
    $("cart").querySelectorAll("[data-q]").forEach(function (i) { i.onchange = function () { setQty(+i.dataset.q, Math.floor(+i.value || 0)); }; });

    var t = totals();
    $("sub").textContent = inr(t.sub);
    $("dsc").textContent = "−" + inr(t.dsc);
    $("gst").textContent = inr(t.gst);
    var tt = $("tot"), prev = tt.textContent;
    tt.textContent = inr(t.tot);
    if (prev !== tt.textContent && t.tot > 0) {
      var trow = tt.parentNode;
      trow.classList.remove("flash");
      void trow.offsetWidth;
      trow.classList.add("flash");
    }
    $("checkout").disabled = !ids.length;
    renderProducts();
    barUpdate();
  }

  $("disc").oninput = renderBill;
  $("clear").onclick = function () { cart = {}; $("disc").value = ""; renderBill(); };

  async function finalize(method) {
    var ids = Object.keys(cart);
    if (!ids.length) return;
    var cm = custMsg();
    if (cm) { toast(cm); return; }

    var t = totals();
    var items = ids.map(function (id) {
      var p = find(+id);
      return { id: p.id, name: p.name, unit: p.unit, qty: cart[id], price: p.price };
    });
    var cust = {
      name: $("cName").value.trim(),
      phone: $("cPhone").value.trim(),
      email: $("cMail").value.trim()
    };

    $("payOk").disabled = true;
    $("payOk").textContent = "Saving to Neon DB…";

    var sale;
    try {
      if (neonConnected) {
        var res = await apiCall("sale", "POST", {
          cust: cust,
          pay: method,
          sub: t.sub,
          dsc: t.dsc,
          gst: t.gst,
          tot: t.tot,
          items: items
        });
        sale = res.sale;
        S.nextBill = sale.no + 1;
      } else {
        throw new Error("Offline fallback");
      }
    } catch (err) {
      sale = {
        no: S.nextBill++,
        cust: cust,
        time: new Date().toISOString(),
        items: items,
        pay: method,
        sub: t.sub,
        dsc: t.dsc,
        gst: t.gst,
        tot: t.tot
      };
    }

    items.forEach(function (it) {
      var p = find(it.id);
      if (p) p.qty = Math.max(0, p.qty - it.qty);
    });
    S.sales.unshift(sale);
    saveCache();

    $("payDlg").close();
    showReceipt(sale);
    cart = {};
    $("disc").value = "";
    ["cName", "cPhone", "cMail"].forEach(function (i) { $(i).value = ""; });
    render();
    toast(neonConnected ? "Invoice #" + sale.no + " saved to Neon PostgreSQL!" : "Invoice #" + sale.no + " saved locally");
  }

  /* STOCK MANAGEMENT */
  function renderStock() {
    var val = S.products.reduce(function (a, p) { return a + p.qty * p.price; }, 0);
    var low = S.products.filter(function (p) { return p.qty > 0 && p.qty <= LOW; }).length;
    var out = S.products.filter(function (p) { return p.qty <= 0; }).length;

    $("stockStats").innerHTML = [
      ["Total SKUs", S.products.length],
      ["Inventory Value", inr(val)],
      ["Low Stock Alerts", low],
      ["Out of Stock", out]
    ].map(function (s) {
      return '<div class="stat"><span>' + s[0] + '</span><b class="mono">' + s[1] + '</b></div>';
    }).join("");

    $("stockRows").innerHTML = S.products.map(function (p) {
      var c = p.qty <= 0 ? "out" : p.qty <= LOW ? "low" : "ok";
      return '<tr>' +
        '<td><span class="pic" style="width:36px;height:36px;font-size:18px;display:inline-grid;vertical-align:middle;margin-right:10px">' + icon(p) + '</span><strong>' + esc(p.name) + '</strong></td>' +
        '<td>' + esc(p.cat) + '</td>' +
        '<td class="n"><input type="number" min="0" step="0.5" value="' + p.price + '" data-pr="' + p.id + '" style="width:88px;text-align:right" class="mono"></td>' +
        '<td class="n"><input class="' + c + ' mono" type="number" min="0" value="' + p.qty + '" data-st="' + p.id + '" style="width:74px;text-align:right"> <small>' + esc(p.unit) + '</small></td>' +
        '<td class="n" style="white-space:nowrap">' +
          '<label class="btn-secondary" style="display:inline-flex;align-items:center;cursor:pointer;padding:6px 10px;font-size:12px">Photo<input type="file" accept="image/*" data-img="' + p.id + '" class="sr"></label> ' +
          '<button class="btn-secondary" style="padding:6px 10px;font-size:12px" data-r="' + p.id + '">+10</button> ' +
          '<button class="btn-danger-outline" style="padding:6px 10px;font-size:12px" data-del="' + p.id + '">Delete</button>' +
        '</td>' +
      '</tr>';
    }).join("");

    $("stockRows").querySelectorAll("[data-r]").forEach(function (b) {
      b.onclick = async function () {
        var id = +b.dataset.r, p = find(id);
        p.qty += 10; saveCache(); render();
        if (neonConnected) {
          try { await apiCall("product", "PUT", { id: id, deltaQty: 10 }); toast("+10 stock synced to Neon"); } catch (e) {}
        }
      };
    });

    $("stockRows").querySelectorAll("[data-pr]").forEach(function (i) {
      i.onchange = async function () {
        var id = +i.dataset.pr, v = +i.value;
        if (!(v > 0)) { toast("Price must be greater than 0"); render(); return; }
        find(id).price = v; saveCache(); render();
        if (neonConnected) {
          try { await apiCall("product", "PUT", { id: id, price: v }); toast("Price updated in Neon DB"); } catch (e) {}
        } else toast("Price updated");
      };
    });

    $("stockRows").querySelectorAll("[data-st]").forEach(function (i) {
      i.onchange = async function () {
        var id = +i.dataset.st, p = find(id);
        p.qty = Math.max(0, Math.floor(+i.value || 0));
        if (cart[p.id] > p.qty) { if (p.qty > 0) cart[p.id] = p.qty; else delete cart[p.id]; }
        saveCache(); render();
        if (neonConnected) {
          try { await apiCall("product", "PUT", { id: id, qty: p.qty }); toast("Stock synced to Neon DB"); } catch (e) {}
        } else toast("Stock updated");
      };
    });

    $("stockRows").querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = async function () {
        var id = +b.dataset.del, p = find(id);
        if (!confirm("Delete " + p.name + " from inventory?")) return;
        S.products = S.products.filter(function (x) { return x.id !== id; });
        delete cart[id]; saveCache(); render();
        if (neonConnected) {
          try { await apiCall("product", "DELETE", null, { id: id }); toast(p.name + " deleted from Neon DB"); } catch (e) {}
        } else toast(p.name + " deleted");
      };
    });
  }

  $("addItem").onclick = async function () {
    var name = $("nName").value.trim(), price = +$("nPrice").value, qty = +$("nQty").value || 0;
    if (!name || !(price > 0)) { toast("Enter a valid product name and price"); return; }
    var payload = {
      name: name,
      cat: $("nCat").value.trim() || "Other",
      unit: $("nUnit").value.trim() || "pc",
      price: price,
      gst: +$("nGst").value || 0,
      qty: qty
    };

    if (neonConnected) {
      try {
        var res = await apiCall("product", "POST", payload);
        var idx = S.products.findIndex(function (p) { return p.id === res.product.id; });
        if (idx > -1) S.products[idx] = res.product;
        else S.products.push(res.product);
        toast(res.restocked ? name + " restocked in Neon DB" : name + " added to Neon DB");
      } catch (err) {
        toast("Error: " + err.message);
        return;
      }
    } else {
      var ex = S.products.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0];
      if (ex) { ex.qty += qty; ex.price = price; toast(name + " restocked"); }
      else {
        S.products.push(Object.assign({ id: Math.max.apply(null, S.products.map(function (p) { return p.id; }).concat(0)) + 1 }, payload));
        toast(name + " added");
      }
    }

    ["nName", "nCat", "nUnit", "nPrice", "nGst", "nQty"].forEach(function (i) { $(i).value = ""; });
    saveCache(); render();
  };

  /* SALES LEDGER */
  function renderSales() {
    var today = new Date().toDateString();
    var ts = S.sales.filter(function (s) { return new Date(s.time).toDateString() === today; });
    var rev = ts.reduce(function (a, s) { return a + Number(s.tot || 0); }, 0);

    $("saleStats").innerHTML = [
      ["Bills Today", ts.length],
      ["Today's Revenue", inr(rev)],
      ["Average Ticket", inr(ts.length ? rev / ts.length : 0)],
      ["Total Invoices", S.sales.length]
    ].map(function (s) {
      return '<div class="stat"><span>' + s[0] + '</span><b class="mono">' + s[1] + '</b></div>';
    }).join("");

    $("saleRows").innerHTML = S.sales.length ? S.sales.slice(0, 100).map(function (s) {
      return '<tr>' +
        '<td class="mono"><strong>#' + s.no + '</strong>' + (s.cust ? '<br><small style="color:var(--mute);font-family:inherit">' + esc(s.cust.name) + '</small>' : '') + '</td>' +
        '<td>' + new Date(s.time).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) + '</td>' +
        '<td>' + s.items.map(function (i) { return esc(i.name) + ' ×' + i.qty; }).join(", ") + '</td>' +
        '<td><span class="pill p-' + esc(s.pay) + '">' + esc(s.pay) + '</span></td>' +
        '<td class="n mono"><strong>' + inr(s.tot) + '</strong></td>' +
        '<td class="n"><button class="btn-secondary" style="padding:5px 11px;font-size:12px" data-rp="' + s.no + '">Receipt</button></td>' +
      '</tr>';
    }).join("") : '<tr><td colspan="6" class="empty">No completed bills yet.</td></tr>';

    $("saleRows").querySelectorAll("[data-rp]").forEach(function (b) {
      b.onclick = function () {
        showReceipt(S.sales.filter(function (s) { return s.no === +b.dataset.rp; })[0]);
      };
    });
  }

  $("resetAll").onclick = async function () {
    if (!confirm("Reset database products and clear sales history?")) return;
    if (neonConnected) {
      try {
        await apiCall("reset", "POST");
        await syncFromNeon();
        toast("Neon database reset to initial catalog");
        return;
      } catch (e) {}
    }
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.reload();
  };

  /* QUICK ADD DIALOG */
  var DF = ["dName", "dCat", "dUnit", "dPrice", "dGst", "dQty"];
  $("newItem").onclick = function () {
    if (!admOK) { askAdmin(function () { $("newItem").click(); }); return; }
    renderCats(); $("newDlg").showModal(); $("dName").focus();
  };
  $("dCancel").onclick = function () { $("newDlg").close(); };
  $("dSave").onclick = async function () {
    var name = $("dName").value.trim(), price = +$("dPrice").value;
    if (!name) { toast("Enter product name"); $("dName").focus(); return; }
    if (!(price > 0)) { toast("Enter price above 0"); $("dPrice").focus(); return; }
    if (S.products.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
      toast(name + " already exists in catalog"); return;
    }
    var payload = {
      name: name,
      cat: $("dCat").value.trim() || "Other",
      unit: $("dUnit").value.trim() || "pc",
      price: price,
      gst: Math.min(28, Math.max(0, +$("dGst").value || 0)),
      qty: Math.max(0, Math.floor(+$("dQty").value || 0))
    };
    if (neonConnected) {
      try {
        var res = await apiCall("product", "POST", payload);
        S.products.push(res.product);
      } catch (err) { toast(err.message); return; }
    } else {
      S.products.push(Object.assign({ id: Math.max.apply(null, S.products.map(function (p) { return p.id; }).concat(0)) + 1 }, payload));
    }
    DF.forEach(function (i) { $(i).value = ""; });
    saveCache(); $("newDlg").close(); cat = "All"; $("q").value = ""; render();
    toast(name + " added to catalog");
  };

  /* ADMIN AUTHENTICATION */
  var AK = KEY + "-admin", admOK = false, admCb = null, cred = null;
  try { cred = JSON.parse(localStorage.getItem(AK)); } catch (e) {}

  function hashPw(pw, salt) {
    var e = new TextEncoder();
    return crypto.subtle.importKey("raw", e.encode(pw), "PBKDF2", false, ["deriveBits"])
      .then(function (k) { return crypto.subtle.deriveBits({ name: "PBKDF2", salt: e.encode(salt), iterations: 150000, hash: "SHA-256" }, k, 256); })
      .then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); });
  }

  function refreshAdmin() {
    $("admBtn").textContent = admOK ? "Log Out Admin" : "Admin Login";
    ["stock", "sales", "staff"].forEach(function (t) {
      var b = document.querySelector('nav button[data-tab="' + t + '"]');
      var labels = { stock: "Inventory", sales: "Sales Ledger", staff: "Staff" };
      var icons = { stock: "📦 ", sales: "📈 ", staff: "👥 " };
      b.innerHTML = '<span class="tab-ic">' + (admOK ? icons[t] : "🔒 ") + '</span>' + labels[t];
    });
  }

  function askAdmin(cb) {
    admCb = cb;
    var setup = !cred;
    $("admTitle").textContent = setup ? "Create Store Admin Account" : "Admin Login";
    $("admHint").textContent = setup
      ? "First-time setup: create an admin username & password (synced to Neon DB)."
      : "Enter your admin credentials to manage inventory & sales.";
    $("aPass2").hidden = !setup;
    $("admOk").textContent = setup ? "Create Account" : "Log In";
    $("admErr").textContent = "";
    $("aPass").value = ""; $("aPass2").value = "";
    $("admDlg").showModal(); $("aUser").focus();
  }

  function admIn() {
    admOK = true;
    $("admDlg").close();
    $("aPass").value = ""; $("aPass2").value = "";
    refreshAdmin();
    toast("Admin authenticated");
    var cb = admCb; admCb = null; if (cb) cb();
  }

  $("admOk").onclick = function () {
    var u = $("aUser").value.trim(), p = $("aPass").value, err = $("admErr");
    err.textContent = "";
    if (!u || !p) { err.textContent = "Enter username and password"; return; }
    if (!window.crypto || !crypto.subtle) { err.textContent = "Secure HTTPS context required."; return; }
    if (!cred) {
      if (p.length < 6) { err.textContent = "Password must be at least 6 characters"; return; }
      if (p !== $("aPass2").value) { err.textContent = "Passwords do not match"; return; }
      var a = new Uint8Array(16); crypto.getRandomValues(a);
      var salt = Array.from(a).join("-");
      hashPw(p, salt).then(async function (h) {
        cred = { u: u, salt: salt, h: h };
        try { localStorage.setItem(AK, JSON.stringify(cred)); } catch (e) {}
        if (neonConnected) {
          try { await apiCall("settings", "POST", { key: "adminCred", value: cred }); } catch (e) {}
        }
        admIn();
      });
    } else {
      hashPw(p, cred.salt).then(function (h) {
        if (u.toLowerCase() === cred.u.toLowerCase() && h === cred.h) admIn();
        else { err.textContent = "Invalid username or password"; $("aPass").value = ""; }
      });
    }
  };
  $("admDlg").onkeydown = function (e) { if (e.key === "Enter") $("admOk").click(); };
  $("admCancel").onclick = function () { admCb = null; $("admDlg").close(); };
  $("admBtn").onclick = function () {
    if (!admOK) { askAdmin(null); return; }
    admOK = false; refreshAdmin();
    document.querySelector('nav button[data-tab="bill"]').click();
    toast("Logged out");
  };
  refreshAdmin();

  /* PAYMENT FLOW */
  var payM = "", payTotal = 0;
  try { $("upiId").value = localStorage.getItem(KEY + "-upi") || ""; } catch (e) {}

  function openPay() {
    if (!Object.keys(cart).length) return;
    var cm = custMsg(); if (cm) { toast(cm); return; }
    payTotal = Math.round(totals().tot * 100) / 100;
    $("payAmt").textContent = inr(payTotal);
    $("cashIn").value = "";
    setPay("");
    $("payDlg").showModal();
  }

  function setPay(m) {
    payM = m;
    $("payOpts").querySelectorAll(".pay-chip").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.m === m); });
    $("payCash").hidden = m !== "Cash";
    $("payUpi").hidden = m !== "UPI";
    $("payCard").hidden = m !== "Card";
    $("payOk").disabled = !m;
    $("payOk").textContent = m === "UPI" ? "Confirm UPI Received" : "Complete Sale";
    if (m === "UPI") drawQr();
    if (m === "Cash") cashChg();
  }

  function cashChg() {
    var r = +$("cashIn").value || 0;
    $("chg").textContent = r >= payTotal ? inr(r - payTotal) : inr(0);
  }

  function drawQr() {
    var id = $("upiId").value.trim(), box = $("qr");
    box.innerHTML = "";
    if (!/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(id)) {
      box.innerHTML = '<small style="color:#64748b">Enter valid store UPI ID above to generate QR</small>';
      $("payOk").disabled = true;
      return;
    }
    try { localStorage.setItem(KEY + "-upi", id); } catch (e) {}
    if (neonConnected) {
      apiCall("settings", "POST", { key: "upiId", value: id }).catch(function () {});
    }
    var link = "upi://pay?pa=" + id + "&pn=" + encodeURIComponent("Shine Mart") + "&am=" + payTotal.toFixed(2) + "&cu=INR&tn=" + encodeURIComponent("Bill " + S.nextBill);
    if (window.QRCode) {
      new QRCode(box, { text: link, width: 190, height: 190, correctLevel: QRCode.CorrectLevel.M });
      $("payOk").disabled = false;
    } else {
      box.innerHTML = '<small style="color:#dc2626">QR generator offline.</small>';
      $("payOk").disabled = true;
    }
  }

  $("upiId").oninput = function () { if (payM === "UPI") drawQr(); };
  $("cashIn").oninput = cashChg;
  $("payOpts").querySelectorAll(".pay-chip").forEach(function (b) { b.onclick = function () { setPay(b.dataset.m); }; });
  $("payCancel").onclick = function () { $("payDlg").close(); };
  $("payOk").onclick = function () {
    if (payM === "Cash" && $("cashIn").value && +$("cashIn").value < payTotal) {
      toast("Cash received is less than bill total");
      return;
    }
    finalize(payM);
  };

  var crow = $("cName").closest(".form-stack");
  $("custBody").appendChild(crow);
  $("checkout").onclick = function () {
    if (!Object.keys(cart).length) return;
    $("custErr").textContent = "";
    $("custDlg").showModal();
    $("cName").focus();
  };
  $("custBack").onclick = function () { $("custDlg").close(); };
  $("custNext").onclick = function () {
    var m = custMsg();
    if (m) { $("custErr").textContent = m; return; }
    $("custDlg").close();
    openPay();
  };
  $("custDlg").onkeydown = function (e) { if (e.key === "Enter") $("custNext").click(); };

  /* THANK YOU SHARE & OFFERS */
  var lastSale = null, DEF_OFFER = "Show this receipt on your next visit for 5% off!";
  function thanksMsg(s) {
    var n = s.cust && s.cust.name ? s.cust.name : "Valued Customer";
    return "Hi " + n + ", thank you for shopping at Shine Mart! Invoice #" + s.no + ", Amount: " + inr(s.tot) + " (" + s.pay + "). " + (S.offer || DEF_OFFER);
  }
  function openLink(u) {
    var a = document.createElement("a"); a.href = u; a.target = "_blank"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }
  $("sWa").onclick = function () { openLink("https://wa.me/91" + lastSale.cust.phone + "?text=" + encodeURIComponent(thanksMsg(lastSale))); };
  $("sSms").onclick = function () { openLink("sms:+91" + lastSale.cust.phone + "?body=" + encodeURIComponent(thanksMsg(lastSale))); };
  $("sMail").onclick = function () { openLink("mailto:" + lastSale.cust.email + "?subject=" + encodeURIComponent("Shine Mart Receipt #" + lastSale.no) + "&body=" + encodeURIComponent(thanksMsg(lastSale))); };
  $("offerIn").value = S.offer || DEF_OFFER;
  $("offerSave").onclick = async function () {
    S.offer = $("offerIn").value.trim();
    saveCache();
    if (neonConnected) {
      try { await apiCall("settings", "POST", { key: "offer", value: S.offer }); toast("Promo offer saved to Neon DB"); return; } catch (e) {}
    }
    toast("Promo offer saved");
  };

/* drawn product pictures */
var SV=function(s){return`<svg viewBox='0 0 48 48' aria-hidden='true'>${s}</svg>`};
var KIND={
 e:function(){return''},
 bowl:function(c){return SV(`<path d='M6 25q18-20 36 0z' fill='${c}' stroke='rgba(0,0,0,.25)'/><path d='M5 25h38q-1 15-19 15T5 25z' fill='#e2e8f0' stroke='#94a3b8'/><rect x='15' y='40' width='18' height='3' rx='1.5' fill='#94a3b8'/><g fill='rgba(0,0,0,.25)'><circle cx='17' cy='19' r='1.2'/><circle cx='24' cy='15' r='1.2'/><circle cx='30' cy='20' r='1.2'/><circle cx='22' cy='21' r='1.2'/></g>`)},
 b:function(c){return SV(`<rect x='19' y='3' width='10' height='6' rx='2' fill='#475569'/><path d='M18 9h12l4 8v24a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V17z' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='17' y='24' width='14' height='13' rx='2' fill='#fff' opacity='.9'/><circle cx='24' cy='30' r='3.5' fill='${c}'/>`)},
 j:function(c){return SV(`<rect x='13' y='6' width='22' height='7' rx='2' fill='#dc2626'/><rect x='10' y='13' width='28' height='30' rx='7' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='14' y='22' width='20' height='13' rx='2' fill='#fff' opacity='.9'/>`)},
 p:function(c){return SV(`<path d='M11 6h26l-2 7 2 29H11l2-29z' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='11' y='6' width='26' height='4' fill='rgba(0,0,0,.2)'/><circle cx='24' cy='27' r='8' fill='#fff' opacity='.9'/><path d='M20 27h8' stroke='${c}' stroke-width='3' stroke-linecap='round'/>`)},
 box:function(c){return SV(`<rect x='10' y='6' width='28' height='36' rx='3' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='14' y='14' width='20' height='14' rx='2' fill='#fff' opacity='.9'/><rect x='14' y='32' width='12' height='3' rx='1.5' fill='#fff' opacity='.8'/>`)},
 soap:function(c){return SV(`<rect x='7' y='16' width='34' height='20' rx='8' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='14' y='23' width='20' height='6' rx='3' fill='#fff' opacity='.85'/><circle cx='36' cy='10' r='4' fill='none' stroke='#38bdf8' stroke-width='1.5'/><circle cx='31' cy='6' r='2.5' fill='none' stroke='#38bdf8' stroke-width='1.5'/>`)},
 tube:function(c){return SV(`<path d='M16 6h16v6l-2 2H18l-2-2z' fill='#e2e8f0' stroke='#94a3b8'/><path d='M14 14h20l-2 28H16z' fill='${c}' stroke='rgba(0,0,0,.25)'/><rect x='18' y='22' width='12' height='9' rx='2' fill='#fff' opacity='.9'/>`)}
};
var RULES=[['eggs','e',''],['toothbrush','e',''],['haldiram','p','#ea580c'],['mustard oil','b','#d4a017'],['olive','b','#8a9a2b'],['soyabean','b','#e8c441'],['coconut','b','#e5e7eb'],['amla','b','#3b2a1a'],[' oil','b','#f5b81c'],['ghee','j','#f4c542'],['peanut','j','#c28a3d'],['jam','j','#7c2d4f'],['mayonnaise','j','#fff3c4'],['chutney','j','#16a34a'],['ketchup','b','#dc2626'],['poha','bowl','#f7e08a'],['rice','bowl','#ffffff'],['toor','bowl','#f2c230'],['moong','bowl','#9bbf3a'],['chana','bowl','#e0a52e'],['masoor','bowl','#e0592a'],['urad','bowl','#e8e0c8'],['rajma','bowl','#8a2f26'],['kabuli','bowl','#e9cf9a'],[' dal','bowl','#f2c230'],['sugar','bowl','#ffffff'],['jaggery','bowl','#a8601a'],['lays','p','#facc15'],['salt','p','#1d4ed8'],['atta','p','#c98f4a'],['maida','p','#f5efe0'],['besan','p','#e9c25a'],['sooji','p','#e8d29a'],['turmeric','bowl','#f2a900'],['chilli','bowl','#d62828'],['coriander powder','bowl','#8aa23a'],['garam','bowl','#7c3f1d'],['kitchen king','bowl','#c2410c'],['masala','bowl','#b45309'],['jeera','bowl','#8b6a3e'],['mustard','bowl','#3b2f20'],['almond','bowl','#c2874a'],['cashew','bowl','#f3e1b5'],['raisin','bowl','#6b3a1e'],['walnut','bowl','#a9794b'],['dates','bowl','#4a2512'],['pistachio','bowl','#9bb84a'],[' tea','box','#7a3b1e'],['coffee','j','#5a3a22'],['bournvita','j','#5b2d1b'],['horlicks','j','#2563eb'],['curd','j','#f8fafc'],['dahi','j','#f8fafc'],['milk','p','#60a5fa'],['paneer','p','#fde68a'],['cheese','p','#fbbf24'],['butter','box','#fde68a'],['coca','b','#b91c1c'],['pepsi','b','#1d4ed8'],['sprite','b','#16a34a'],['thums','b','#451a03'],['water','b','#38bdf8'],['juice','b','#fb923c'],['oats','box','#f59e0b'],['corn flakes','box','#f59e0b'],['chocos','box','#78350f'],['soap','soap','#f472b6'],['shampoo','b','#38bdf8'],['paste','tube','#ef4444'],['conditioner','b','#a78bfa'],['liquid','b','#22c55e'],['cleaner','b','#0ea5e9'],[' bar','soap','#22c55e'],['detergent','p','#2563eb'],['biscuit','p','#e0782a'],['rusk','p','#d97706'],['noodles','p','#f59e0b']];
var CATKIND={'Cooking Oil':['b','#f5b81c'],'Ghee & Butter':['j','#f4c542'],'Rice':['bowl','#ffffff'],'Atta & Flour':['p','#c98f4a'],'Pulses & Dal':['bowl','#f2c230'],'Sugar & Salt':['bowl','#ffffff'],'Tea & Coffee':['box','#7a3b1e'],'Dairy & Eggs':['p','#60a5fa'],'Biscuits & Cookies':['p','#e0782a'],'Snacks & Namkeen':['p','#ea580c'],'Noodles & Pasta':['p','#f59e0b'],'Cold Drinks & Juice':['b','#dc2626'],'Spices & Masala':['bowl','#d97706'],'Sauces & Spreads':['j','#dc2626'],'Breakfast & Cereal':['box','#f59e0b'],'Dry Fruits':['bowl','#c2874a'],'Bath & Soap':['soap','#f472b6'],'Hair Care':['b','#38bdf8'],'Oral Care':['tube','#ef4444'],'Detergent & Cleaning':['p','#2563eb']};
function drawn(p){var n=' '+p.name.toLowerCase(),i,r;for(i=0;i<RULES.length;i++){r=RULES[i];if(n.indexOf(r[0])>-1)return KIND[r[1]](r[2])}r=CATKIND[p.cat];return r?KIND[r[0]](r[1]):''}
/* brand + picture */
var CATICON={'Cooking Oil':'🛢️','Ghee & Butter':'🧈','Rice':'🍚','Atta & Flour':'🌾','Pulses & Dal':'🫘','Sugar & Salt':'🧂','Tea & Coffee':'☕','Dairy & Eggs':'🥛','Bread & Bakery':'🍞','Biscuits & Cookies':'🍪','Snacks & Namkeen':'🥨','Noodles & Pasta':'🍜','Cold Drinks & Juice':'🥤','Spices & Masala':'🌶️','Sauces & Spreads':'🥫','Breakfast & Cereal':'🥣','Dry Fruits':'🥜','Fruits & Vegetables':'🥕','Bath & Soap':'🧼','Hair Care':'🧴','Oral Care':'🪥','Detergent & Cleaning':'🧺','Grains':'🌾','Pulses':'🫘','Essentials':'🧂','Oil':'🛢️','Beverages':'☕','Dairy':'🥛','Vegetables':'🥕','Snacks':'🍪','Household':'🧽'};
var KWICON=[['egg','🥚'],['banana','🍌'],['apple','🍎'],['tomato','🍅'],['potato','🥔'],['onion','🧅'],['lemon','🍋'],['cucumber','🥒'],['cheese','🧀'],['water','💧'],['juice','🧃'],['butter','🧈'],['salt','🧂'],['coffee','☕'],['noodles','🍜'],['toothbrush','🪥'],['popcorn','🍿']];
var BRANDS=['Tata Sampann','Tata Tea','Tata','Mother Dairy','India Gate','Wagh Bakri','Taj Mahal','Red Label','Top Ramen','Act II','Head & Shoulders','Clinic Plus','Close Up','Surf Excel','English Oven','Fortune','Saffola','Dhara','Gemini','Patanjali','Figaro','Amul','Gowardhan','Britannia','Daawat','Kohinoor','Aashirvaad','Pillsbury','Nescafe','Bru','Nandini','Modern','Parle','Sunfeast','Lays','Kurkure','Bingo','Haldiram','Maggi','Yippee','Chings','Bambino','Real','Tropicana','Bisleri','Kinley','Everest','MDH','Kissan','Funfoods','Sundrop','Kelloggs','Quaker','Lux','Dove','Lifebuoy','Dettol','Pears','Santoor','Pantene','Parachute','Dabur','Colgate','Pepsodent','Sensodyne','Oral-B','Ariel','Tide','Rin','Wheel','Vim','Harpic','Lizol','Colin','Comfort'];
function brandOf(p){for(var i=0;i<BRANDS.length;i++)if(p.name.indexOf(BRANDS[i]+' ')===0)return BRANDS[i];return''}
function nameHtml(p){var b=brandOf(p);return(b?'<small class="brand">'+esc(b)+'</small><br>':'')+'<b>'+esc(b?p.name.slice(b.length+1):p.name)+'</b>'}
function icon(p){if(p.img)return'<img src="'+p.img+'" alt="">';var d=drawn(p);if(d)return d;var n=p.name.toLowerCase();for(var i=0;i<KWICON.length;i++)if(n.indexOf(KWICON[i][0])>-1)return KWICON[i][1];return CATICON[p.cat]||'🛒'}


  $("stockRows").addEventListener("change", function (e) {
    var inp = e.target;
    if (!inp.dataset || !inp.dataset.img || !inp.files[0]) return;
    var id = +inp.dataset.img, p = find(id), fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = async function () {
        var c = document.createElement("canvas"); c.width = c.height = 96;
        var x = c.getContext("2d"), s = Math.min(im.width, im.height);
        x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 96, 96);
        p.img = c.toDataURL("image/jpeg", 0.72);
        saveCache(); render();
        if (neonConnected) {
          try { await apiCall("product", "PUT", { id: id, img: p.img }); toast("Photo synced to Neon DB"); return; } catch (err) {}
        }
        toast("Photo added for " + p.name);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(inp.files[0]);
  });

  /* MOBILE CART BAR */
  var billVis = false;
  function barUpdate() {
    var n = Object.keys(cart).length, t = totals();
    $("billBar").hidden = !(n > 0 && !$("bill").hidden && !billVis);
    if (n) $("barTxt").textContent = n + (n > 1 ? " items" : " item") + " · " + inr(t.tot);
  }
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) { billVis = es[0].isIntersecting; barUpdate(); }, { threshold: 0.2 }).observe(document.querySelector("#bill aside"));
  }
  $("billBar").onclick = function () {
    var a = document.querySelector("#bill aside");
    a.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* THERMAL RECEIPT MODAL */
  function showReceipt(s) {
    var d = new Date(s.time).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    $("rcptBody").innerHTML =
      '<div style="display:block;text-align:center"><h2 style="margin:0">Shine Mart</h2><small>Invoice #' + s.no + ' · ' + d + '</small></div>' +
      (s.cust ? '<div style="display:block;margin-top:8px"><small>Customer: <b>' + esc(s.cust.name) + '</b><br>Mobile: ' + esc(s.cust.phone) + (s.cust.email ? '<br>Email: ' + esc(s.cust.email) : '') + '</small></div>' : '') +
      '<hr class="rl">' +
      s.items.map(function (i) {
        return '<div><span>' + esc(i.name) + '<br><small>' + i.qty + ' ' + esc(i.unit) + ' × ' + inr(i.price) + '</small></span><span class="mono">' + inr(i.price * i.qty) + '</span></div>';
      }).join("") +
      '<hr class="rl">' +
      '<div><span>Subtotal</span><span class="mono">' + inr(s.sub) + '</span></div>' +
      (s.dsc > 0 ? '<div><span>Discount</span><span class="mono">−' + inr(s.dsc) + '</span></div>' : '') +
      '<div><span>GST</span><span class="mono">' + inr(s.gst) + '</span></div>' +
      '<div style="font-size:16px;margin-top:4px"><b>Grand Total</b><b class="mono">' + inr(s.tot) + '</b></div>' +
      '<div><span>Payment Mode</span><span>' + esc(s.pay) + '</span></div>' +
      '<p style="text-align:center;margin:12px 0 0;font-size:12px">Thank you for shopping at Shine Mart!<br><small>CREATED BY HARSHAL JOSHI</small></p>';
    lastSale = s;
    $("msgPrev").textContent = thanksMsg(s);
    $("sMail").disabled = !(s.cust && s.cust.email);
    $("sWa").disabled = $("sSms").disabled = !s.cust;
    $("rcpt").showModal();
  }

  $("pPrint").onclick = function () { window.print(); };

  /* STAFF MANAGEMENT */
  function staffStatusClass(status) {
    if (status === "On Leave") return "leave";
    if (status === "Inactive") return "inactive";
    return "";
  }

  function renderStaff() {
    var active = S.staff.filter(function (s) { return s.status === "Active"; }).length;
    var leave = S.staff.filter(function (s) { return s.status === "On Leave"; }).length;
    $("staffStats").innerHTML = [
      ["Total Staff", S.staff.length],
      ["Active", active],
      ["On Leave", leave],
      ["Inactive", S.staff.length - active - leave]
    ].map(function (s) {
      return '<div class="stat"><span>' + s[0] + '</span><b class="mono">' + s[1] + '</b></div>';
    }).join("");

    $("staffRows").innerHTML = S.staff.length ? S.staff.map(function (s) {
      return '<tr>' +
        '<td data-label="Name"><input value="' + esc(s.name) + '" data-staff-name="' + s.id + '" aria-label="Staff name"></td>' +
        '<td data-label="Role"><input value="' + esc(s.role || "Staff") + '" data-staff-role="' + s.id + '" aria-label="Staff role"></td>' +
        '<td data-label="Phone"><input type="tel" maxlength="10" value="' + esc(s.phone || "") + '" data-staff-phone="' + s.id + '" aria-label="Staff phone"></td>' +
        '<td data-label="Email"><input type="email" value="' + esc(s.email || "") + '" data-staff-email="' + s.id + '" aria-label="Staff email"></td>' +
        '<td data-label="Shift"><input value="' + esc(s.shift || "General") + '" data-staff-shift="' + s.id + '" aria-label="Staff shift"></td>' +
        '<td data-label="Status"><select data-staff-status="' + s.id + '" aria-label="Staff status">' +
          ["Active", "On Leave", "Inactive"].map(function (status) {
            return '<option value="' + status + '"' + (s.status === status ? " selected" : "") + '>' + status + "</option>";
          }).join("") +
        '</select></td>' +
        '<td class="n" data-label="Actions"><button class="btn-danger-outline" style="padding:6px 10px;font-size:12px" data-staff-delete="' + s.id + '">Remove staff</button></td>' +
      '</tr>';
    }).join("") : '<tr><td colspan="7" class="empty">No staff members added yet.</td></tr>';

    $("staffRows").querySelectorAll("[data-staff-delete]").forEach(function (b) {
      b.onclick = async function () {
        var id = +b.dataset.staffDelete;
        var staff = S.staff.filter(function (s) { return s.id === id; })[0];
        if (!staff || !confirm("Remove " + staff.name + " from staff?")) return;
        S.staff = S.staff.filter(function (s) { return s.id !== id; });
        saveCache();
        renderStaff();
        if (neonConnected) {
          try { await apiCall("staff", "DELETE", null, { id: id }); toast("Staff member removed"); return; } catch (e) {}
        }
        toast("Staff member removed");
      };
    });

    var inputs = $("staffRows").querySelectorAll("[data-staff-name],[data-staff-role],[data-staff-phone],[data-staff-email],[data-staff-shift],[data-staff-status]");
    inputs.forEach(function (input) {
      input.onchange = async function () {
        var id = +(input.dataset.staffName || input.dataset.staffRole || input.dataset.staffPhone || input.dataset.staffEmail || input.dataset.staffShift || input.dataset.staffStatus);
        var s = S.staff.filter(function (item) { return item.id === id; })[0];
        if (!s) return;
        s.name = ($("staffRows").querySelector('[data-staff-name="' + id + '"]').value || "").trim();
        s.role = ($("staffRows").querySelector('[data-staff-role="' + id + '"]').value || "").trim() || "Staff";
        s.phone = ($("staffRows").querySelector('[data-staff-phone="' + id + '"]').value || "").trim();
        s.email = ($("staffRows").querySelector('[data-staff-email="' + id + '"]').value || "").trim();
        s.shift = ($("staffRows").querySelector('[data-staff-shift="' + id + '"]').value || "").trim() || "General";
        s.status = $("staffRows").querySelector('[data-staff-status="' + id + '"]').value;
        if (!s.name || !/^\d{10}$/.test(s.phone)) {
          toast("Name and a valid 10-digit phone are required");
          renderStaff();
          return;
        }
        if (s.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email)) {
          toast("Enter a valid email address");
          renderStaff();
          return;
        }
        saveCache();
        renderStaff();
        if (neonConnected) {
          try { await apiCall("staff", "PUT", s); toast("Staff details saved"); return; } catch (e) {}
        }
        toast("Staff details saved");
      };
    });
  }

  $("addStaff").onclick = async function () {
    var payload = {
      name: $("staffName").value.trim(),
      role: $("staffRole").value.trim() || "Staff",
      phone: $("staffPhone").value.trim(),
      email: $("staffEmail").value.trim(),
      shift: $("staffShift").value.trim() || "General",
      status: $("staffStatus").value
    };
    if (!payload.name) { toast("Enter staff full name"); $("staffName").focus(); return; }
    if (!/^\d{10}$/.test(payload.phone)) { toast("Enter a valid 10-digit mobile number"); $("staffPhone").focus(); return; }
    if (payload.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email)) { toast("Enter a valid email address"); $("staffEmail").focus(); return; }

    if (neonConnected) {
      try {
        var result = await apiCall("staff", "POST", payload);
        S.staff.push(result.staff);
      } catch (e) { toast(e.message); return; }
    } else {
      var nextId = Math.max.apply(null, S.staff.map(function (s) { return s.id; }).concat([0])) + 1;
      S.staff.push(Object.assign({ id: nextId }, payload));
    }
    ["staffName", "staffRole", "staffPhone", "staffEmail", "staffShift"].forEach(function (id) { $(id).value = ""; });
    $("staffStatus").value = "Active";
    saveCache();
    renderStaff();
    toast(payload.name + " added to staff");
  };

  function render() {
    renderCats();
    renderProducts();
    renderBill();
    renderStock();
    renderSales();
    renderStaff();
  }

  render();
  syncFromNeon();
})();
