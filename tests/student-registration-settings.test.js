// Run with: node tests/student-registration-settings.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const scripts = path.join(root, "IISD_Configuration", "web_root", "admin", "iisd_configuration", "scripts");
const registration = JSON.parse(fs.readFileSync(path.join(root, "IISD_Student_Extensions", "web_root",
  "admin", "iisd_configuration", "registrations", "registration_IISD_Student_Extensions.json"), "utf8"));
const groups = JSON.parse(fs.readFileSync(path.join(scripts, "..", "student-demographics-default-column-groups.json"), "utf8"));

function deferred() {
  let state = "pending", args;
  const callbacks = { done: [], fail: [], always: [] };
  const result = {};
  for (const kind of Object.keys(callbacks)) {
    result[kind] = fn => {
      if (state === "pending") callbacks[kind].push(fn);
      else if (kind === "always" || kind === state) fn(...args);
      return result;
    };
  }
  function finish(next, values) {
    state = next;
    args = values;
    callbacks[next].forEach(fn => fn(...args));
    callbacks.always.forEach(fn => fn(...args));
    return result;
  }
  result.resolve = (...values) => finish("done", values);
  result.reject = (...values) => finish("fail", values);
  result.promise = () => result;
  return result;
}

function page(module, saved) {
  function element(value = "") {
    return { value, attrs: {}, props: {}, handlers: {}, children: [], disabled: false };
  }
  const nodes = {
    "#student-config-form": element(),
    "#iisd-config": element(saved || ""),
    "#field-order tbody": element(),
    "#column-groups": element(),
    "#extension-field-catalog tbody": element(),
    "#config-status": element(),
    "#registration-status": element(),
    "#student-legal-name-enabled": element(),
    "#disableOriginalContactTypes": element(),
    "#reset-config": element(),
    "#add-column-group": element(),
    "#add-submit-button": element()
  };
  nodes["#student-config-form"].attrs["data-iisd-module"] = module;
  nodes["#reset-config"].props.disabled = true;
  const formInput = element();
  function wrap(items) {
    return {
      length: items.length,
      attr(name, value) {
        if (arguments.length === 1) return items[0] && items[0].attrs[name];
        items.forEach(item => { item.attrs[name] = value; });
        return this;
      },
      prop(name, value) {
        if (arguments.length === 1) return items[0] && items[0].props[name];
        items.forEach(item => { item.props[name] = value; item[name] = value; });
        return this;
      },
      val(value) {
        if (!arguments.length) return items[0] && items[0].value;
        items.forEach(item => { item.value = value; });
        return this;
      },
      text(value) { items.forEach(item => { item.text = value; }); return this; },
      addClass() { return this; },
      removeClass() { return this; },
      empty() { items.forEach(item => { item.children = []; }); return this; },
      append(...children) { items.forEach(item => item.children.push(...children)); return this; },
      appendTo(parent) { parent.append(this); return this; },
      remove() { return this; },
      find(selector) { return wrap(selector === ":input" ? [formInput] : []); },
      filter(fn) { return wrap(items.filter((item, index) => fn.call(item, index, item))); },
      on(event, selector, handler) {
        items.forEach(item => { item.handlers[event] = handler || selector; });
        return this;
      },
      trigger(event) {
        const eventObject = { prevented: false, preventDefault() { this.prevented = true; } };
        items.forEach(item => { if (item.handlers[event]) item.handlers[event].call(item, eventObject); });
        return eventObject;
      }
    };
  }
  function $j(selector) {
    if (typeof selector === "string" && selector[0] === "<") return wrap([element()]);
    return wrap(nodes[selector] ? [nodes[selector]] : []);
  }
  const requests = [];
  $j.ajax = options => {
    const request = deferred();
    requests.push({ url: options.url, request });
    return request;
  };
  $j.getJSON = url => $j.ajax({ url });
  $j.Deferred = deferred;
  let transfer;
  const window = {
    confirm: () => true,
    IISDConfigurationTransfer: {
      setStatus(target, message, severity) {
        target.text(message);
        nodes["#registration-status"].severity = severity;
      },
      setup(jquery, options) { transfer = options; }
    }
  };
  const context = { window, console: { info() {}, warn() {}, error() {} }, require(names, callback) { callback($j); } };
  const definition = module === "transfer" ? "student-edittransfer1" :
    module === "emergency" ? "student-emergency" : "student-demographics";
  for (const file of [`${definition}-definition.js`, "registrations.js", "student-settings.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(scripts, file), "utf8"), context, { filename: file });
  }
  return { nodes, requests, formInput, $j, getConfig: () => transfer.getConfig() };
}

function finishLoading(instance, installed) {
  assert.strictEqual(instance.requests.length, 1, "Defaults must wait for registration");
  assert(instance.formInput.disabled, "Settings must be disabled while registration loads");
  assert(instance.$j("#student-config-form").trigger("submit").prevented, "Early submit must be blocked");
  instance.requests[0].request.resolve({ version: 1, files: ["registration_IISD_Student_Extensions.json"] });
  assert.strictEqual(instance.requests.length, 2, "The plugin manifest must load before defaults");
  if (installed) instance.requests[1].request.resolve(registration);
  else instance.requests[1].request.reject({ status: 404 }, "error");
  if (instance.requests.length === 3) instance.requests[2].request.resolve(groups);
  assert(!instance.formInput.disabled, "Settings must be enabled after loading");
  assert(!instance.nodes["#reset-config"].props.disabled, "Reset must be available after loading");
}

for (const [module, pageName] of [
  ["demographics", "student-demographics"],
  ["transfer", "student-edittransfer1"],
  ["emergency", "student-emergency"]
]) {
  for (const installed of [false, true]) {
    const instance = page(module);
    finishLoading(instance, installed);
    const count = installed ? registration.fields.filter(field => field.rows[pageName]).length : 0;
    assert.strictEqual(instance.nodes["#extension-field-catalog tbody"].children.length, count,
      `${pageName}: catalog must reflect the installed registration`);
    const expectedDefaults = installed && module === "demographics" ? 9 : 0;
    assert.strictEqual(instance.getConfig().additionalFields.length, expectedDefaults);
    instance.$j("#reset-config").trigger("click");
    assert.strictEqual(instance.getConfig().additionalFields.length, expectedDefaults, `${pageName}: reset defaults`);
  }
}

const saved = {
  version: 1, order: ["mapping:mapping-custom"], hiddenFields: ["mapping:mapping-custom"],
  additionalFields: [{ label: "School Email", source: "extension", table: "u_iisd_students",
    field: "school_email", orderId: "mapping-custom", writeBack: "" }]
};
for (const installed of [false, true]) {
  const instance = page("demographics", JSON.stringify(saved));
  finishLoading(instance, installed);
  const result = instance.getConfig();
  assert.strictEqual(result.additionalFields.length, 1);
  assert.strictEqual(result.additionalFields[0].orderId, "mapping-custom");
  assert.strictEqual(result.additionalFields[0].table, installed ? "U_IISD_Students" : "u_iisd_students");
  assert.strictEqual(result.hiddenFields[0], "mapping:mapping-custom");
}
const failed = page("demographics", JSON.stringify(saved));
failed.requests[0].request.resolve({ version: 1, files: ["registration_IISD_Student_Extensions.json"] });
failed.requests[1].request.reject({ status: 500 }, "error");
failed.requests[2].request.resolve(groups);
assert(failed.nodes["#registration-status"].text.includes("HTTP 500"), "Registration errors must be visible");
assert.strictEqual(failed.getConfig().additionalFields[0].orderId, "mapping-custom",
  "A registration error must not discard a saved mapping");
console.log("Student registration settings checks passed.");
