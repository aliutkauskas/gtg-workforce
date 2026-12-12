/// <reference path="../pb_data/types.d.ts" />
// Sample data only: rename the old example circuit names to generic levels (L1, L2).
migrate((app) => {
  const keys = { tasks: /^cr\d+$/, pdocs: /^pd\d+$/, diary: /^dy-20261211-p4$/ };
  const fix = s => s.replace(/HEL16 smoke dampers/g, "Level 1 smoke dampers").replace(/HEL16 fire alarm loop/g, "Level 1 fire alarm loop").replace(/HEL17 smoke dampers/g, "Level 2 smoke dampers")
    .replace(/HEL16 (smoke damper wiring schematic|containment layout)/g, "Level 1 $1").replace(/HEL17 smoke damper wiring schematic/g, "Level 2 smoke damper wiring schematic")
    .replace(/HEL16: /g, "Level 1: ").replace(/HEL16/g, "L1").replace(/HEL17/g, "L2");
  Object.keys(keys).forEach(col => {
    app.findRecordsByFilter("docs", "col = {:c}", "", 0, 0, { c: col }).forEach(r => {
      if (!keys[col].test(r.getString("key"))) return;
      const raw = r.getString("data"); if (raw.indexOf("HEL1") < 0) return;
      r.set("data", JSON.parse(fix(raw))); app.save(r);
    });
  });
}, (app) => {});
