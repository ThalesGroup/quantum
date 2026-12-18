/**
 * Quantum Figma plugin: draws components of the design system in the open Figma file, bound to
 * Figma variables. packages/figma/build.mjs prepends `const PLAN = …;` (src/plan.mjs) and
 * writes this file as packages/figma/dist/code.js, next to its manifest.
 *
 * 1. Variables: finds or creates one collection per token tier and one variable per token, then
 *    sets every value (literal or alias) in every mode. Running it again updates them in place:
 *    each variable is tagged with its token path and found by that tag first, then by its name, so
 *    it keeps its id (and the bindings of every layer) even when renamed by hand; a variable of the
 *    Quantum collections that no token produces any more is reported, and left as it is (#148 step 2).
 * 2. Components: on a page named after each component, draws every variant's node tree, sets each
 *    value from the plan, binds it to its variable, and combines the variants into a component set
 *    with its text, boolean and instance swap properties. A component set that already exists is
 *    updated in place (#148 step 3): the set, each variant and each layer of the same name and type
 *    are kept and redrawn, so they keep their ids, the instances of every file keep their main
 *    component and the overrides designers made on its layers, and the properties keep their keys
 *    (the values instances set). A variant the plan no longer has is reported and kept.
 *
 * Text styles (#148 step 8): between 1 and 2, finds or creates a text style per text style token
 * (`text.*`), its fields bound to its members' variables; a drawn text carries the style its token
 * aliases, and no typography variable of its own (team, #148 step 8: Figma drops a style whose
 * fields a text binds). Running it again updates the styles in place.
 *
 * The "Variables only" command (figma.command `variables`) does step 1 and the text styles, for
 * every token, and draws nothing; "Variables and components" creates only the variables the
 * components and the text styles bind.
 *
 * The window (`__html__`, src/ui/ui.mjs) follows the run: the plugin posts a message per step and
 * yields every few variants so that it repaints; it stays open on the summary until closed.
 *
 * Runs in Figma's plugin sandbox: plain JavaScript, no optional chaining, no object spread.
 */

var warnings = [];

function warn(message) {
  if (warnings.indexOf(message) === -1) warnings.push(message);
}

/** A message to the window (src/ui/ui.js). */
function post(message) {
  figma.ui.postMessage(message);
}

/** Lets Figma deliver the posted messages and the window repaint. */
function tick() {
  return new Promise(function (resolve) { setTimeout(resolve, 0); });
}

/** Variants drawn between two progress messages. */
var PROGRESS_EVERY = 8;

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------

/** The shared plugin data key that tags a variable with its token path (#148 step 2). */
var TOKEN_TAG = 'token';

/** The token path a variable stands for (`button.container.gap.medium`): its plan name, dotted. */
function tokenPathOf(name) {
  return name.split('/').join('.');
}

function tagOf(variable) {
  try {
    return variable.getSharedPluginData('quantum', TOKEN_TAG);
  } catch (e) {
    return '';
  }
}

/**
 * Creates or updates the plan's collections and variables. `every` lists the name of every variable
 * the tokens produce (`PLAN.variables`, whatever the command syncs): a variable of these collections
 * that is none of them, by tag or by name, is an orphan, reported and left as it is.
 */
async function syncVariables(plan, every) {
  var existingCollections = await figma.variables.getLocalVariableCollectionsAsync();
  var existingVariables = await figma.variables.getLocalVariablesAsync();
  var collections = {};

  plan.collections.forEach(function (spec) {
    var collection = existingCollections.find(function (c) { return c.name === spec.name; });
    var created = !collection;
    if (created) collection = figma.variables.createVariableCollection(spec.name);
    var modeIds = {};
    spec.modes.forEach(function (modeName, i) {
      var mode = collection.modes.find(function (m) { return m.name === modeName; });
      if (!mode && created && i === 0) {
        collection.renameMode(collection.modes[0].modeId, modeName);
        mode = collection.modes[0];
      }
      if (mode) {
        modeIds[modeName] = mode.modeId;
        return;
      }
      try {
        modeIds[modeName] = collection.addMode(modeName);
      } catch (e) {
        // upstream(figma): one mode per collection on the Starter (formerly Free) plan; the Dark values are left out there.
        warn('Collection "' + spec.name + '" could not get the mode "' + modeName + '" (' + e.message + '): its values are left out.');
      }
    });
    try {
      // Every tier is published, raw included: projects alias it from their own semantic variables (#148 step 7).
      collection.hiddenFromPublishing = false;
    } catch (e) {
      warn('Collection "' + spec.name + '": hiddenFromPublishing not set (' + e.message + ').');
    }
    collections[spec.key] = { collection: collection, modeIds: modeIds };
  });

  // A variable found by its tag first (its token path), in its collection, then by its name.
  var byTag = {};
  existingVariables.forEach(function (v) {
    var tag = tagOf(v);
    if (tag) byTag[v.variableCollectionId + ' ' + tag] = v;
  });

  // Every variable first, so that any alias finds its target.
  var byName = {};
  plan.variables.forEach(function (spec) {
    var target = collections[spec.collection].collection;
    var path = tokenPathOf(spec.name);
    var variable = byTag[target.id + ' ' + path] || existingVariables.find(function (v) { return v.variableCollectionId === target.id && v.name === spec.name; });
    if (variable && variable.resolvedType !== spec.type) {
      warn('Variable "' + spec.name + '" exists as ' + variable.resolvedType + ', expected ' + spec.type + ': left as it is.');
      return;
    }
    if (variable && variable.name !== spec.name) {
      // Renamed by hand: the repository names it (the name is the code syntax designers read in Dev Mode too).
      var former = variable.name;
      try {
        variable.name = spec.name;
        warn('Variable "' + former + '" renamed back to "' + spec.name + '", its token\'s name.');
      } catch (e) {
        warn('Variable "' + former + '" could not be renamed back to "' + spec.name + '": ' + e.message);
      }
    }
    variable = variable || figma.variables.createVariable(spec.name, target, spec.type);
    variable.setSharedPluginData('quantum', TOKEN_TAG, path);
    byName[spec.name] = variable;
  });

  // Orphans: in a Quantum collection, produced by no token any more (deleted or renamed in the repository).
  var produced = {};
  every.forEach(function (name) { produced[tokenPathOf(name)] = true; });
  var ours = {};
  Object.keys(collections).forEach(function (key) { ours[collections[key].collection.id] = true; });
  var orphans = existingVariables.filter(function (v) {
    return ours[v.variableCollectionId] && !produced[tagOf(v) || tokenPathOf(v.name)];
  }).map(function (v) { return v.name; });
  if (orphans.length) {
    console.warn('Quantum: variables no token produces any more, left as they are:\n' + orphans.join('\n'));
    warn(plural(orphans.length, 'variable') + ' of the Quantum collections ' + (orphans.length === 1 ? 'matches' : 'match') + ' no token any more, left as ' + (orphans.length === 1 ? 'it is' : 'they are') + ' (delete ' + (orphans.length === 1 ? 'it' : 'them') + ' once nothing uses ' + (orphans.length === 1 ? 'it' : 'them') + '): ' + orphans.slice(0, 5).join(', ') + (orphans.length > 5 ? '…' : '') + '.');
  }

  plan.variables.forEach(function (spec) {
    var variable = byName[spec.name];
    if (!variable) return;
    var modeIds = collections[spec.collection].modeIds;
    Object.keys(spec.values).forEach(function (modeName) {
      if (!modeIds[modeName]) return;
      var value = spec.values[modeName];
      if (value && typeof value === 'object' && value.alias) {
        var target = byName[value.alias];
        if (!target) {
          warn('Variable "' + spec.name + '" aliases "' + value.alias + '", which could not be created.');
          return;
        }
        value = figma.variables.createVariableAlias(target);
      }
      variable.setValueForMode(modeIds[modeName], value);
    });
    variable.description = spec.description;
    variable.hiddenFromPublishing = false;
    try {
      variable.scopes = spec.scopes;
    } catch (e) {
      warn('Variable "' + spec.name + '": scopes not set (' + e.message + ').');
    }
    Object.keys(spec.codeSyntax).forEach(function (platform) {
      variable.setVariableCodeSyntax(platform, spec.codeSyntax[platform]);
    });
  });
  return byName;
}

// ---------------------------------------------------------------------------
// Fonts: every family and weight a component draws, loaded once
// ---------------------------------------------------------------------------

var FALLBACK_FONT = { family: 'Inter', style: 'Regular' };

var WEIGHT_STYLES = {
  100: ['Thin'],
  200: ['ExtraLight', 'Extra Light'],
  300: ['Light'],
  400: ['Regular'],
  500: ['Medium'],
  600: ['SemiBold', 'Semi Bold'],
  700: ['Bold'],
  800: ['ExtraBold', 'Extra Bold'],
  900: ['Black'],
};

/** "family/weight" -> the loaded FontName, or null when Figma has none. */
var fonts = {};

function fontKey(family, weight) {
  return family + '/' + weight;
}

/** Loads `family` in the style of `weight` (or Regular). */
async function loadFont(family, weight) {
  var key = fontKey(family, weight);
  if (key in fonts) return;
  fonts[key] = null;
  var styles = (WEIGHT_STYLES[weight] || []).concat(['Regular']);
  for (var i = 0; i < styles.length; i++) {
    var font = { family: family, style: styles[i] };
    try {
      await figma.loadFontAsync(font);
      if (i >= (WEIGHT_STYLES[weight] || []).length) warn('Font "' + family + '" has no style for weight ' + weight + ': drawn in Regular.');
      fonts[key] = font;
      return;
    } catch (e) {
      // Try the next style.
    }
  }
  warn('The font "' + family + '" is not available in Figma: its text is drawn in Inter Regular.');
}

async function loadFonts(component) {
  var wanted = [];
  function collect(node) {
    if (node.typography) wanted.push([valueOf(node.typography.fontFamily), valueOf(node.typography.fontWeight)]);
    (node.children || []).forEach(collect);
  }
  component.variants.forEach(function (v) { collect(v.root); });
  for (var i = 0; i < wanted.length; i++) await loadFont(wanted[i][0], wanted[i][1]);
}

// ---------------------------------------------------------------------------
// Drawing: a binding is a variable name; set its value (PLAN.values), then bind the variable
// ---------------------------------------------------------------------------

var variables = {};

/** The resolved value of a binding in the default mode. */
function valueOf(name) {
  return PLAN.values[name];
}

/**
 * Writes a field only when its value differs (#148 step 3): every write to a component already in
 * the file costs Figma a layout and an update of its instances, so a run that changes nothing must
 * write nothing.
 */
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function assign(node, field, value) {
  if (!same(node[field], value)) node[field] = value;
}

/** A paint as compared: its type, then its variable or its color and opacity. */
function paintKey(p) {
  var bound = p.boundVariables && p.boundVariables.color;
  return p.type + ' ' + (bound ? bound.id : JSON.stringify(p.color) + ' ' + (p.opacity === undefined ? 1 : p.opacity)) + (p.visible === false ? ' hidden' : '');
}

function setPaints(node, field, paints) {
  var current = node[field];
  if (current && current !== figma.mixed && current.length === paints.length && current.every(function (p, i) { return paintKey(p) === paintKey(paints[i]); })) return;
  node[field] = paints;
}

/** The variable bound to a field, or null; a text's typography field holds one per range. */
function boundId(node, field) {
  var bound = node.boundVariables && node.boundVariables[field];
  if (Array.isArray(bound)) bound = bound.length === 1 ? bound[0] : null;
  return bound ? bound.id : null;
}

function bindVariable(node, field, name) {
  var variable = variables[name];
  if (!variable) return warn('No variable "' + name + '" for ' + field + '.');
  if (boundId(node, field) === variable.id) return;
  try {
    node.setBoundVariable(field, variable);
  } catch (e) {
    warn('Could not bind ' + field + ' to "' + name + '": ' + e.message);
  }
}

/** Sets a field to a value (width and height through resize). */
function setField(node, field, value) {
  try {
    var pixels = function (v) { return v && v.unit === 'PIXELS' && v.value === value; };
    if (field === 'width') {
      if (node.width !== value) node.resize(value, node.height);
    } else if (field === 'height') {
      if (node.height !== value) node.resize(node.width, value);
    } else if (field === 'lineHeight') {
      if (!pixels(node.lineHeight)) node.lineHeight = { unit: 'PIXELS', value: value };
    } else if (field === 'letterSpacing') {
      if (!pixels(node.letterSpacing)) node.letterSpacing = { unit: 'PIXELS', value: value };
    } else if (field === 'opacity') {
      // An opacity variable holds a percentage, as Figma reads it; the layer property is 0-1.
      assign(node, 'opacity', value / 100);
    } else {
      assign(node, field, value);
    }
  } catch (e) {
    warn('Could not set ' + field + ' on ' + node.name + ': ' + e.message);
  }
}

function solid(name) {
  var c = valueOf(name);
  var paint = { type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a };
  var variable = variables[name];
  if (!variable) {
    warn('No variable "' + name + '" for a color.');
    return paint;
  }
  return figma.variables.setBoundVariableForPaint(paint, 'color', variable);
}

var SIDES = ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'];

/** Paints, values computed from tokens (`set`) and bound fields (`bind`) of a node. */
/** Fields Figma takes only on an auto layout frame or its child: set once the node is appended (applySizing). */
var LAYOUT_LIMITS = ['minWidth', 'minHeight', 'maxWidth', 'maxHeight'];

function isAutoLayout(node) {
  return node.layoutMode !== undefined && node.layoutMode !== 'NONE';
}

function applyFields(node, spec) {
  if (spec.fills) setPaints(node, 'fills', [solid(spec.fills)]);
  else if (spec.type === 'frame' || (spec.type === 'ellipse' && !(spec.arc && spec.strokes))) setPaints(node, 'fills', []);
  // An arc's stroke is drawn as its fill (drawShape).
  if (spec.strokes && !spec.arc) {
    setPaints(node, 'strokes', [solid(spec.strokes)]);
    assign(node, 'strokeAlign', spec.type === 'vector' ? 'CENTER' : 'INSIDE');
  }
  var bind = spec.bind || {};
  // A border on some sides only: the others are 0.
  if (SIDES.some(function (s) { return s in bind; })) SIDES.forEach(function (s) { if (!(s in bind)) setField(node, s, 0); });
  var set = spec.set || {};
  // A vector's path is drawn at its size: resizing it would stretch the mark to its bounds.
  var sized = function (field) { return spec.type !== 'vector' || (field !== 'width' && field !== 'height'); };
  Object.keys(set).filter(sized).forEach(function (field) { setField(node, field, set[field]); });
  // A minimum or maximum on a frame without auto layout waits for its parent (applySizing).
  var now = function (field) { return LAYOUT_LIMITS.indexOf(field) < 0 || isAutoLayout(node); };
  Object.keys(bind).filter(sized).filter(now).forEach(function (field) {
    if (field !== 'fontFamily' && field !== 'fontWeight') setField(node, field, valueOf(bind[field]));
    bindVariable(node, field, bind[field]);
  });
  // A bound size stays the size: an auto layout frame would otherwise hug its children.
  if (node.layoutMode !== undefined && node.layoutMode !== 'NONE') {
    if (bind.width) assign(node, 'layoutSizingHorizontal', 'FIXED');
    if (bind.height) assign(node, 'layoutSizingVertical', 'FIXED');
  }
}

/** Width and height: HUG, FILL (in an auto layout parent) or a fixed number of pixels. */
function applySizing(node, spec, parent) {
  var inLayout = !!parent && parent.layoutMode !== undefined && parent.layoutMode !== 'NONE';
  var autoLayout = node.layoutMode !== undefined && node.layoutMode !== 'NONE';
  [['width', 'layoutSizingHorizontal'], ['height', 'layoutSizingVertical']].forEach(function (pair) {
    var want = spec[pair[0]];
    if (want === undefined) return;
    try {
      if (typeof want === 'number') {
        setField(node, pair[0], want);
        if (inLayout || autoLayout) assign(node, pair[1], 'FIXED');
      } else if (want !== 'FILL' || inLayout) {
        assign(node, pair[1], want);
      }
    } catch (e) {
      warn('Could not size ' + node.name + ' (' + pair[0] + ' ' + want + '): ' + e.message);
    }
  });
  // A maximum width holds in an auto layout frame or on its direct child: set once appended.
  if (spec.maxWidth !== undefined && (inLayout || autoLayout)) setField(node, 'maxWidth', spec.maxWidth);
  // The bound minimums and maximums applyFields left for a frame without auto layout, now that it is in its parent.
  var bind = spec.bind || {};
  if (!autoLayout && spec.type !== 'vector') {
    LAYOUT_LIMITS.filter(function (field) { return field in bind; }).forEach(function (field) {
      if (!inLayout) return warn('Could not set ' + field + ' on ' + node.name + ': it is neither an auto layout frame nor its child.');
      setField(node, field, valueOf(bind[field]));
      bindVariable(node, field, bind[field]);
    });
  }
}

// ---------------------------------------------------------------------------
// Text styles
// ---------------------------------------------------------------------------

/** Text style name -> its id, for the texts drawn after. */
var textStyles = {};

/** Sets a text style's or a text's typography fields (`t`, from the plan), each bound to its variable when its font loaded. */
function applyTypography(node, t, font) {
  if (t.lineHeight) assign(node, 'lineHeight', t.lineHeight);
  assign(node, 'fontSize', valueOf(t.fontSize));
  if (t.letterSpacing) setField(node, 'letterSpacing', valueOf(t.letterSpacing));
  ['fontSize', 'letterSpacing', 'fontFamily', 'fontWeight'].forEach(function (field) {
    if (t[field] && (font || field === 'fontSize' || field === 'letterSpacing')) bindVariable(node, field, t[field]);
  });
}

async function syncTextStyles(styles) {
  var existing = await figma.getLocalTextStylesAsync();
  for (var i = 0; i < styles.length; i++) {
    var spec = styles[i];
    await loadFont(valueOf(spec.fontFamily), valueOf(spec.fontWeight));
    var font = fonts[fontKey(valueOf(spec.fontFamily), valueOf(spec.fontWeight))];
    var style = existing.find(function (s) { return s.name === spec.name; });
    if (!style) {
      style = figma.createTextStyle();
      style.name = spec.name;
    }
    try {
      var fontName = font || FALLBACK_FONT;
      if (!style.fontName || style.fontName.family !== fontName.family || style.fontName.style !== fontName.style) style.fontName = fontName;
      assign(style, 'description', spec.description);
      applyTypography(style, spec, font);
    } catch (e) {
      warn('Text style "' + spec.name + '" could not be set: ' + e.message);
    }
    textStyles[spec.name] = style.id;
  }
}

/** Texts waiting for their text style, applied after each variant is drawn (the call is asynchronous). */
var styledTexts = [];

/**
 * Applies each waiting text's style. The text binds no typography variable over it: Figma would
 * replace the style with them (team, #148 step 8: a component text carries its style alone). When
 * the style cannot be applied, the text keeps its own variables.
 */
async function applyTextStyles() {
  var pending = styledTexts;
  styledTexts = [];
  for (var i = 0; i < pending.length; i++) {
    var p = pending[i];
    try {
      if (p.node.textStyleId !== textStyles[p.t.style]) await p.node.setTextStyleIdAsync(textStyles[p.t.style]);
    } catch (e) {
      warn('Could not apply the text style "' + p.t.style + '": ' + e.message);
      applyTypography(p.node, p.t, p.font);
    }
  }
}

// ---------------------------------------------------------------------------
// Updating in place (#148 step 3): an existing node of the same type is redrawn, not replaced
// ---------------------------------------------------------------------------

/** The existing node when it can be updated in place as `type`, else null (a new one is created). */
function reusable(existing, type) {
  return existing && existing.type === type ? existing : null;
}

function tryToAssign(node, field, value) {
  try {
    assign(node, field, value);
  } catch (e) {
    // A field the node does not take (a minimum size outside auto layout): nothing to reset.
  }
}

/** Fields a frame drawn by the plugin may carry, back to Figma's defaults before it is redrawn. */
var FRAME_DEFAULTS = [
  ['paddingTop', 0], ['paddingRight', 0], ['paddingBottom', 0], ['paddingLeft', 0],
  ['itemSpacing', 0], ['cornerRadius', 0], ['strokeWeight', 1], ['opacity', 1], ['effects', []],
  ['minWidth', null], ['maxWidth', null], ['minHeight', null], ['maxHeight', null],
];

/**
 * Clears what an earlier run set on a node updated in place and the plan (`spec`) no longer sets,
 * so that only the plan's fields remain: a variable binding, a property reference, strokes and, on
 * a frame, its layout fields. A field the plan sets again is left to it, and a field already at its
 * default is not written. An instance keeps the rest: what is set on it is an override.
 */
function resetNode(node, spec) {
  var bind = spec.bind || {};
  var set = spec.set || {};
  var parts = Object.keys(bind).concat(Object.keys(set));
  var planned = function (field) {
    if (field in bind || field in set || spec[field] !== undefined) return true;
    // Per corner or per side, the whole is set by its parts.
    if (field === 'cornerRadius') return parts.some(function (f) { return /Radius$/.test(f); });
    if (field === 'strokeWeight') return parts.some(function (f) { return /^stroke.*Weight$/.test(f); });
    return false;
  };
  var bound = node.boundVariables || {};
  Object.keys(bound).forEach(function (field) {
    // Paints carry their own binding, replaced with the paint; a field the plan binds is bound again.
    if (field === 'fills' || field === 'strokes' || field === 'effects' || field === 'textRangeFills' || field === 'componentProperties' || planned(field)) return;
    try {
      node.setBoundVariable(field, null);
    } catch (e) {
      warn('Could not unbind ' + field + ' of ' + node.name + ': ' + e.message);
    }
  });
  var refs = node.componentPropertyReferences || {};
  var wanted = { characters: !!spec.textProperty, visible: !!spec.visibleProperty, mainComponent: !!spec.swapProperty };
  if (Object.keys(refs).some(function (k) { return !wanted[k]; })) {
    var keep = {};
    Object.keys(refs).forEach(function (k) { if (wanted[k]) keep[k] = refs[k]; });
    tryToAssign(node, 'componentPropertyReferences', keep);
  }
  // Its place in its parent's layout, set again from the plan (applySizing, finish).
  if (node.visible === false) tryToAssign(node, 'visible', true);
  if (!spec.absolute) tryToAssign(node, 'layoutPositioning', 'AUTO');
  if (spec.width !== 'FILL' && spec.height !== 'FILL') {
    tryToAssign(node, 'layoutGrow', 0);
    tryToAssign(node, 'layoutAlign', 'INHERIT');
  }
  if (node.type === 'INSTANCE') return;
  if (!spec.strokes && !spec.arc) tryToAssign(node, 'strokes', []);
  if (node.locked) tryToAssign(node, 'locked', false);
  if (node.type === 'TEXT' && !spec.textDecoration) tryToAssign(node, 'textDecoration', 'NONE');
  if (node.type === 'VECTOR' && !spec.constraints) tryToAssign(node, 'constraints', { horizontal: 'MIN', vertical: 'MIN' });
  if (node.type === 'ELLIPSE' && !spec.arc) tryToAssign(node, 'arcData', { startingAngle: 0, endingAngle: 2 * Math.PI, innerRadius: 0 });
  if (node.type === 'FRAME' || node.type === 'COMPONENT') {
    // Before its layout goes: Figma takes a minimum or a maximum only on an auto layout frame.
    FRAME_DEFAULTS.forEach(function (pair) { if (!planned(pair[0])) tryToAssign(node, pair[0], pair[1]); });
    if (!spec.wrap) tryToAssign(node, 'layoutWrap', 'NO_WRAP');
    if (!spec.layout) tryToAssign(node, 'layoutMode', 'NONE');
  }
}

/** The main component of each instance of a component set updated in place, by instance id (read once, asynchronously). */
var mainOf = {};

async function readMainComponents(set) {
  mainOf = {};
  var instances = set.findAll(function (n) { return n.type === 'INSTANCE'; });
  for (var i = 0; i < instances.length; i++) {
    var main = await instances[i].getMainComponentAsync();
    if (main) mainOf[instances[i].id] = main.id;
  }
}

/**
 * Points an instance updated in place at the component it now shows; Figma keeps the overrides of
 * layers of the same name. Its main component is read beforehand (readMainComponents): it cannot be
 * read synchronously with documentAccess dynamic-page, the manifest's.
 */
function showComponent(instance, component) {
  if (mainOf[instance.id] === component.id) return;
  try {
    instance.swapComponent(component);
  } catch (e) {
    warn('Could not swap ' + instance.name + ' for ' + component.name + ': ' + e.message);
  }
}

/**
 * Loads the fonts of the texts of a component set updated in place: Figma changes a text's
 * characters or font only once the fonts it holds are loaded.
 */
async function loadFontsOf(set) {
  var texts = set.findAll(function (n) { return n.type === 'TEXT'; });
  var seen = {};
  for (var i = 0; i < texts.length; i++) {
    var text = texts[i];
    var names = text.fontName === figma.mixed ? text.getRangeAllFontNames(0, text.characters.length) : [text.fontName];
    for (var j = 0; j < names.length; j++) {
      var key = names[j].family + ' ' + names[j].style;
      if (seen[key]) continue;
      seen[key] = true;
      try {
        await figma.loadFontAsync(names[j]);
      } catch (e) {
        warn('The font ' + key + ' of ' + set.name + ' is not available: its texts cannot be updated.');
      }
    }
  }
}

function drawText(spec, existing) {
  var text = reusable(existing, 'TEXT');
  if (text) resetNode(text, spec);
  else text = figma.createText();
  assign(text, 'name', spec.name);
  var t = spec.typography;
  var font = t ? fonts[fontKey(valueOf(t.fontFamily), valueOf(t.fontWeight))] : null;
  var fontName = font || FALLBACK_FONT;
  if (!text.fontName || text.fontName === figma.mixed || text.fontName.family !== fontName.family || text.fontName.style !== fontName.style) text.fontName = fontName;
  assign(text, 'characters', spec.text);
  assign(text, 'textAutoResize', spec.width === 'FILL' ? 'HEIGHT' : 'WIDTH_AND_HEIGHT');
  if (spec.textDecoration) assign(text, 'textDecoration', spec.textDecoration);
  if (t) {
    // A text with a style takes its fields from it (applyTextStyles); the others bind their own variables.
    if (t.style && textStyles[t.style]) styledTexts.push({ node: text, t: t, font: font });
    else applyTypography(text, t, font);
  }
  applyFields(text, { type: 'text', fills: spec.fills, bind: spec.bind, set: spec.set });
  return text;
}

function drawShape(spec, existing) {
  var node = reusable(existing, spec.type === 'ellipse' ? 'ELLIPSE' : 'VECTOR');
  if (node) resetNode(node, spec);
  else node = spec.type === 'ellipse' ? figma.createEllipse() : figma.createVector();
  assign(node, 'name', spec.name);
  if (spec.type === 'vector') {
    var size = (spec.set && spec.set.width) || (spec.bind && spec.bind.width && valueOf(spec.bind.width)) || 24;
    var scale = size / 24;
    var data = spec.path.replace(/-?\d*\.?\d+/g, function (n) { return String(+(parseFloat(n) * scale).toFixed(3)); });
    // NONE draws an open stroked path; NONZERO a filled shape (the Icon placeholder's glyph).
    assign(node, 'vectorPaths', [{ windingRule: spec.fillRule || 'NONE', data: data }]);
    if (spec.strokeCap) assign(node, 'strokeCap', spec.strokeCap);
  }
  // Figma gives a new vector a 1 px black stroke: a shape colored by its fill alone (the Icon
  // placeholder, its strokes outlined) keeps none (#148 step 1c).
  if (!spec.strokes) setPaints(node, 'strokes', []);
  applyFields(node, spec);
  // SCALE: the shape follows its frame when an instance of it is resized (an icon slot's size).
  if (spec.constraints) assign(node, 'constraints', spec.constraints);
  if (spec.arc) {
    // A stroked open arc closes as a pie in Figma: draw the stroke as a filled ring sector instead.
    var weight = spec.bind && spec.bind.strokeWeight ? valueOf(spec.bind.strokeWeight) : (spec.set && spec.set.strokeWeight) || 0;
    var inner = node.width > 0 && spec.strokes ? Math.max(0, 1 - (2 * weight) / node.width) : 0;
    if (spec.strokes) {
      setPaints(node, 'fills', [solid(spec.strokes)]);
      setPaints(node, 'strokes', []);
    }
    assign(node, 'arcData', { startingAngle: spec.arc[0] * 2 * Math.PI, endingAngle: spec.arc[1] * 2 * Math.PI, innerRadius: inner });
  }
  return node;
}

/** Component sets of the Material Symbols library, by glyph, imported before a component is drawn. */
var symbolSets = {};

/** Imports the library's glyphs a component uses; a glyph that cannot be imported is drawn as the Icon placeholder. */
async function loadSymbols(plan) {
  for (var i = 0; i < (plan.symbols || []).length; i++) {
    var symbol = plan.symbols[i];
    if (symbolSets[symbol.glyph]) continue;
    try {
      symbolSets[symbol.glyph] = await figma.importComponentSetByKeyAsync(symbol.key);
    } catch (e) {
      warn('Could not import the icon "' + symbol.glyph + '" from the Material Symbols library (is it published, and does your account have access to it?): the Icon placeholder stands in. ' + e.message);
    }
  }
}

/**
 * The variant of a library glyph to draw at a size: Fill and Grade as the Iconography foundation
 * (material-symbols.json), the smallest Size at least as large (the largest otherwise); the instance
 * is then resized to the slot, its vector following by its constraints. Null when not imported.
 */
function symbolVariant(glyph, size) {
  var set = symbolSets[glyph];
  if (!set) return null;
  var fixed = PLAN.symbolVariant || {};
  var candidates = set.children.filter(function (c) {
    var props = c.variantProperties || {};
    return Object.keys(fixed).every(function (k) { return props[k] === undefined || props[k] === fixed[k]; });
  });
  if (!candidates.length) candidates = set.children.slice();
  var px = function (c) { return parseFloat((c.variantProperties || {}).Size) || c.width; };
  candidates.sort(function (a, b) { return px(a) - px(b); });
  for (var i = 0; i < candidates.length; i++) if (px(candidates[i]) >= size) return candidates[i];
  return candidates[candidates.length - 1];
}

/** The Icon placeholder, standing in for a glyph that could not be imported. */
function placeholderIcon() {
  return sets.icon ? sets.icon.children[0] : null;
}

/** An instance of a library glyph (`symbol` node), sized and colored by its slot. */
function drawSymbol(spec, existing) {
  var size = spec.bind && spec.bind.width ? valueOf(spec.bind.width) : 24;
  var component = symbolVariant(spec.symbol.glyph, size) || placeholderIcon();
  if (!component) {
    warn('No icon to draw "' + spec.symbol.glyph + '" in ' + spec.name + '.');
    return null;
  }
  var instance = reusable(existing, 'INSTANCE');
  if (instance) {
    resetNode(instance, spec);
    showComponent(instance, component);
  } else {
    instance = component.createInstance();
  }
  assign(instance, 'name', spec.name);
  instanceOf[instance.id] = component.id;
  if (spec.bind) applyFields(instance, { type: 'instance', bind: spec.bind, set: spec.set });
  applyOverrides(instance, spec.overrides);
  return instance;
}

/** Swaps nested icons of an instance for library glyphs (`swaps`: INSTANCE_SWAP property -> glyph). */
function applySwaps(instance, swaps) {
  var props = instance.componentProperties || {};
  Object.keys(swaps || {}).forEach(function (name) {
    var key = Object.keys(props).find(function (k) { return k.split('#')[0] === name; });
    if (!key) return warn('"' + instance.name + '" has no property "' + name + '".');
    // The variant closest to the size of the nested icon it replaces.
    var nested = instance.findAll(function (n) {
      var refs = n.componentPropertyReferences || {};
      return refs.mainComponent === key;
    })[0];
    var component = symbolVariant(swaps[name].glyph, nested ? nested.width : 24);
    if (!component || props[key].value === component.id) return;
    var change = {};
    change[key] = component.id;
    try {
      instance.setProperties(change);
    } catch (e) {
      warn('Could not swap "' + name + '" of ' + instance.name + ' for "' + swaps[name].glyph + '": ' + e.message);
    }
  });
}

/** The component each drawn instance shows, by node id: the default of its INSTANCE_SWAP property. */
var instanceOf = {};

/**
 * Overrides the paints of the instance's layers of a given name with the slot's color (#148 step 1c):
 * Figma keeps them on a swap when the new component has a layer of that name.
 */
function applyOverrides(instance, overrides) {
  Object.keys(overrides || {}).forEach(function (layer) {
    var found = instance.findAll(function (n) { return n.name === layer; });
    if (!found.length) return warn('"' + instance.name + '" has no layer "' + layer + '" to color.');
    found.forEach(function (n) {
      if (overrides[layer].fills) setPaints(n, 'fills', [solid(overrides[layer].fills)]);
      if (overrides[layer].strokes) setPaints(n, 'strokes', [solid(overrides[layer].strokes)]);
    });
  });
}

/** A variant of another component's set, matched by its variant property values. */
function drawInstance(spec, existing) {
  var set = sets[spec.component];
  if (!set) {
    warn('No component set for "' + spec.component + '": its instances are left out.');
    return null;
  }
  var variant = set.children.find(function (c) {
    var props = c.variantProperties || {};
    return Object.keys(spec.variant).every(function (k) { return props[k] === String(spec.variant[k]); });
  });
  if (!variant) {
    warn('No variant of "' + spec.component + '" matches ' + JSON.stringify(spec.variant) + '.');
    return null;
  }
  var instance = reusable(existing, 'INSTANCE');
  if (instance) {
    resetNode(instance, spec);
    showComponent(instance, variant);
  } else {
    instance = variant.createInstance();
  }
  assign(instance, 'name', spec.name);
  instanceOf[instance.id] = variant.id;
  // A bound size (an icon slot's): the instance is resized, its shape following by its constraints.
  if (spec.bind) applyFields(instance, { type: 'instance', bind: spec.bind, set: spec.set });
  applyOverrides(instance, spec.overrides);
  var texts = spec.texts || {};
  var props = instance.componentProperties || {};
  Object.keys(texts).forEach(function (name) {
    var key = Object.keys(props).find(function (k) { return k.split('#')[0] === name; });
    if (!key) return warn('"' + spec.component + '" has no property "' + name + '".');
    if (props[key].value === texts[name]) return;
    var change = {};
    change[key] = texts[name];
    instance.setProperties(change);
  });
  applySwaps(instance, spec.swaps);
  return instance;
}

function drawFrame(spec, isRoot, existing) {
  var node = reusable(existing, isRoot ? 'COMPONENT' : 'FRAME');
  if (node) resetNode(node, spec);
  else node = isRoot ? figma.createComponent() : figma.createFrame();
  // A variant is named after its properties (drawComponent).
  if (!isRoot) assign(node, 'name', spec.name);
  assign(node, 'clipsContent', false);
  if (spec.layout) {
    assign(node, 'layoutMode', spec.layout);
    // Hugging, unless a size of the plan fixes an axis (applyFields, applySizing): that one is left to it.
    var horizontal = spec.layout === 'HORIZONTAL';
    var fixed = function (axis) {
      var bind = spec.bind || {};
      var set = spec.set || {};
      return axis in bind || axis in set || typeof spec[axis] === 'number';
    };
    if (!fixed(horizontal ? 'width' : 'height')) assign(node, 'primaryAxisSizingMode', 'AUTO');
    if (!fixed(horizontal ? 'height' : 'width')) assign(node, 'counterAxisSizingMode', 'AUTO');
    var align = spec.align || {};
    assign(node, 'primaryAxisAlignItems', align.primary || 'MIN');
    assign(node, 'counterAxisAlignItems', align.counter || 'MIN');
    // A wrapping row: what does not fit goes to the next row (layoutWrap needs a HORIZONTAL layout).
    if (spec.wrap) assign(node, 'layoutWrap', 'WRAP');
    // CSS border-box: the border takes room inside the box, before the padding.
    try {
      assign(node, 'strokesIncludedInLayout', true);
    } catch (e) {
      warn('Strokes not included in the layout (' + e.message + '): borders overlap the padding.');
    }
  }
  applyFields(node, spec);
  return node;
}

/** The node type each plan node type draws. */
var FIGMA_TYPES = { frame: 'FRAME', text: 'TEXT', instance: 'INSTANCE', symbol: 'INSTANCE', ellipse: 'ELLIPSE', vector: 'VECTOR' };

/**
 * Draws a node and its subtree, appended to `parent`; collects in `refs` the nodes that show a
 * component property. `out` pairs every drawn node with its spec, for `finish`. `existing`, when
 * the component is updated in place, is the node drawn there by an earlier run: it is redrawn,
 * and so are its children of the same name and type, in the plan's order; its other children
 * (a layer the plan no longer has, the focus ring drawn again) are removed.
 */
function drawNode(spec, parent, refs, out, isRoot, existing, index) {
  var node;
  if (spec.type === 'frame') node = drawFrame(spec, isRoot, existing);
  else if (spec.type === 'text') node = drawText(spec, existing);
  else if (spec.type === 'instance') node = drawInstance(spec, existing);
  else if (spec.type === 'symbol') node = drawSymbol(spec, existing);
  else node = drawShape(spec, existing);
  if (!node) return null;
  // At its place among its parent's children: a node already there is not moved (a move is a write too).
  if (parent && parent.children[index] !== node) parent.insertChild(index, node);
  // An instance's layers are its component's: only a frame's children are the plan's.
  // A text, a vector or an ellipse has no children in Figma.
  var former = node === existing && node.type !== 'INSTANCE' && node.children ? node.children.slice() : [];
  var placed = 0;
  (spec.children || []).forEach(function (child) {
    var match = null;
    for (var i = 0; i < former.length; i++) {
      if (former[i].name === child.name && former[i].type === FIGMA_TYPES[child.type]) {
        match = former.splice(i, 1)[0];
        break;
      }
    }
    if (drawNode(child, node, refs, out, false, match, placed)) placed += 1;
  });
  former.forEach(function (stale) {
    // The focus ring is drawn once the tree is laid out (finish): kept for drawFocusRing.
    if (spec.focusRing && stale.name === 'focus-ring' && stale.type === 'FRAME') return;
    stale.remove();
  });
  applySizing(node, spec, parent);
  if (spec.textProperty && node.type === 'TEXT') refs.push({ node: node, property: spec.textProperty, field: 'characters' });
  if (spec.visibleProperty) refs.push({ node: node, property: spec.visibleProperty, field: 'visible' });
  if (spec.swapProperty && node.type === 'INSTANCE') refs.push({ node: node, property: spec.swapProperty, field: 'mainComponent', component: instanceOf[node.id] });
  out.push({ node: node, spec: spec });
  return node;
}

/** Absolute positions, then focus rings: once the whole tree is laid out (children first). */
function finish(drawn) {
  drawn.forEach(function (d) {
    var spec = d.spec;
    var node = d.node;
    var parent = node.parent;
    if (!spec.absolute || !parent) return;
    if (parent.layoutMode && parent.layoutMode !== 'NONE') assign(node, 'layoutPositioning', 'ABSOLUTE');
    if (spec.absolute.x !== undefined) assign(node, 'x', spec.absolute.x === 'center' ? (parent.width - node.width) / 2 : spec.absolute.x);
    if (spec.absolute.y !== undefined) assign(node, 'y', spec.absolute.y === 'center' ? (parent.height - node.height) / 2 : spec.absolute.y);
  });
  drawn.forEach(function (d) {
    if (d.spec.focusRing) drawFocusRing(d.node, d.spec.focusRing);
  });
}

function drawFocusRing(node, ring) {
  var offset = typeof ring.offset === 'number' ? ring.offset : valueOf(ring.offset);
  var radius = typeof node.topLeftRadius === 'number' ? node.topLeftRadius : 0;
  // The ring an earlier run drew, updated in place (#148 step 3).
  var frame = node.children.find(function (c) { return c.name === 'focus-ring' && c.type === 'FRAME'; });
  if (!frame) frame = figma.createFrame();
  assign(frame, 'name', 'focus-ring');
  setPaints(frame, 'fills', []);
  // Last, above the content.
  if (node.children[node.children.length - 1] !== frame) node.appendChild(frame);
  if (node.layoutMode && node.layoutMode !== 'NONE') assign(frame, 'layoutPositioning', 'ABSOLUTE');
  if (frame.width !== node.width + 2 * offset || frame.height !== node.height + 2 * offset) frame.resize(node.width + 2 * offset, node.height + 2 * offset);
  assign(frame, 'x', -offset);
  assign(frame, 'y', -offset);
  assign(frame, 'constraints', { horizontal: 'STRETCH', vertical: 'STRETCH' });
  setPaints(frame, 'strokes', [solid(ring.stroke)]);
  assign(frame, 'strokeAlign', 'OUTSIDE');
  setField(frame, 'strokeWeight', valueOf(ring.strokeWeight));
  bindVariable(frame, 'strokeWeight', ring.strokeWeight);
  // The outline follows the border radius, pushed out by the offset: a sum Figma cannot bind.
  // upstream(figma): no expression in a variable binding.
  assign(frame, 'cornerRadius', radius + offset);
  assign(frame, 'locked', true);
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/** Component id -> its component set in this file (drawn or updated now), for instances. */
var sets = {};

async function findPage(name) {
  var page = figma.root.children.find(function (p) { return p.name === name; });
  if (!page) {
    page = figma.createPage();
    page.name = name;
  }
  await page.loadAsync();
  return page;
}

/** Offsets of a grid's cells along one axis: each cell as large as its largest variant. */
function offsets(sizes, gutter, gap) {
  var out = [];
  var at = gutter;
  for (var i = 0; i < sizes.length; i++) {
    out.push(at);
    at += (sizes[i] || 0) + gap;
  }
  out.push(at - gap + gutter);
  return out;
}

/** What a set drawn by the plugin is tagged with: { id, version, fingerprint }, or {}. */
function componentData(node) {
  try {
    var data = node.getSharedPluginData('quantum', 'component');
    return data ? JSON.parse(data) : {};
  } catch (e) {
    return {};
  }
}

function componentTag(node) {
  return componentData(node).id || '';
}

function setPluginData(node, key, value) {
  if (node.getSharedPluginData('quantum', key) !== value) node.setSharedPluginData('quantum', key, value);
}

/** The variant a plan variant updates in place: tagged with its name, else named so. */
function formerVariant(set, name, taken) {
  var free = set.children.filter(function (c) { return c.type === 'COMPONENT' && taken.indexOf(c) < 0; });
  var tagged = free.find(function (c) { return c.getSharedPluginData('quantum', 'variant') === name; });
  return tagged || free.find(function (c) { return c.name === name; }) || null;
}

/**
 * Draws a component set, or updates in place the one an earlier run drew on its page (found by its
 * tag, then by its name). A set drawn from the same fingerprint (src/plan.mjs, withFingerprints) is
 * left as it is: nothing would differ. Returns { set, updated, current }.
 */
async function drawComponent(plan, progress) {
  var page = await findPage(plan.page);
  var existing = page.children.find(function (n) { return n.type === 'COMPONENT_SET' && componentTag(n) === plan.id; })
    || page.children.find(function (n) { return n.type === 'COMPONENT_SET' && n.name === plan.name; });
  if (existing && plan.fingerprint && componentData(existing).fingerprint === plan.fingerprint) {
    sets[plan.id] = existing;
    assign(existing, 'name', plan.name);
    return { set: existing, current: true };
  }
  await figma.setCurrentPageAsync(page);
  await loadFonts(plan);
  await loadSymbols(plan);
  if (existing) {
    await loadFontsOf(existing);
    await readMainComponents(existing);
  }

  var drawn = [];
  var taken = [];
  for (var i = 0; i < plan.variants.length; i++) {
    var variant = plan.variants[i];
    var refs = [];
    var nodes = [];
    var former = existing ? formerVariant(existing, variant.name, taken) : null;
    if (former) taken.push(former);
    var node = drawNode(variant.root, null, refs, nodes, true, former);
    assign(node, 'name', variant.name);
    setPluginData(node, 'variant', variant.name);
    finish(nodes);
    await applyTextStyles();
    drawn.push({ node: node, refs: refs, variant: variant });
    if ((i + 1) % PROGRESS_EVERY === 0) {
      progress(i + 1);
      await tick();
    }
  }
  var set;
  var stale = [];
  if (existing) {
    set = existing;
    drawn.forEach(function (d) { if (taken.indexOf(d.node) < 0) set.appendChild(d.node); });
    // A variant the plan no longer has: instances may still show it, so it is kept, below the others.
    stale = set.children.filter(function (c) { return taken.indexOf(c) < 0 && !drawn.some(function (d) { return d.node === c; }); });
    if (stale.length) warn(plural(stale.length, 'variant') + ' of ' + plan.name + ' no longer in the design system, kept below the others (delete ' + (stale.length === 1 ? 'it' : 'them') + ' once nothing uses ' + (stale.length === 1 ? 'it' : 'them') + '): ' + stale.map(function (c) { return c.name; }).slice(0, 3).join('; ') + (stale.length > 3 ? '…' : '') + '.');
  } else {
    set = figma.combineAsVariants(drawn.map(function (d) { return d.node; }), page);
  }
  assign(set, 'name', plan.name);
  assign(set, 'description', plan.description + (plan.note ? ' ' + plan.note : '') + ' Quantum ' + plan.id + ' ' + plan.version + '.');
  sets[plan.id] = set;

  var widths = [];
  var heights = [];
  drawn.forEach(function (d) {
    widths[d.variant.column] = Math.max(widths[d.variant.column] || 0, d.node.width);
    heights[d.variant.row] = Math.max(heights[d.variant.row] || 0, d.node.height);
  });
  var xs = offsets(widths, 40, 24);
  var ys = offsets(heights, 40, 24);
  drawn.forEach(function (d) {
    assign(d.node, 'x', xs[d.variant.column]);
    assign(d.node, 'y', ys[d.variant.row] + ((heights[d.variant.row] || 0) - d.node.height) / 2);
  });
  var width = xs[xs.length - 1];
  var height = ys[ys.length - 1];
  var x = 40;
  stale.forEach(function (c) {
    assign(c, 'x', x);
    assign(c, 'y', height);
    x += c.width + 24;
    width = Math.max(width, x - 24 + 40);
  });
  if (stale.length) height += Math.max.apply(null, stale.map(function (c) { return c.height; })) + 40;
  if (set.width !== width || set.height !== height) set.resizeWithoutConstraints(width, height);

  // A property an earlier run added keeps its key, so instances keep the value they set (#148 step 3).
  var definitions = existing ? set.componentPropertyDefinitions || {} : {};
  var kept = {};
  plan.properties.filter(function (p) { return p.kind !== 'VARIANT'; }).forEach(function (property) {
    var targets = [];
    drawn.forEach(function (d) {
      d.refs.forEach(function (r) { if (r.property === property.name) targets.push(r); });
    });
    if (!targets.length) return;
    // An INSTANCE_SWAP property's default is the component its instances show.
    var value = property.kind === 'INSTANCE_SWAP' ? targets[0].component : property.default;
    var key = Object.keys(definitions).find(function (k) { return k.split('#')[0] === property.name && definitions[k].type === property.kind; });
    try {
      if (key && definitions[key].defaultValue !== value) key = set.editComponentProperty(key, { defaultValue: value });
      else if (!key) key = set.addComponentProperty(property.name, property.kind, value);
    } catch (e) {
      return warn('Could not ' + (key ? 'update' : 'add') + ' the property "' + property.name + '" of ' + plan.name + ': ' + e.message);
    }
    kept[key] = true;
    targets.forEach(function (r) {
      var refs = {};
      var current = r.node.componentPropertyReferences || {};
      if (current[r.field] === key) return;
      Object.keys(current).forEach(function (k) { refs[k] = current[k]; });
      refs[r.field] = key;
      r.node.componentPropertyReferences = refs;
    });
  });
  // A property the plan no longer has shows on no layer: removed.
  Object.keys(definitions).forEach(function (k) {
    if (definitions[k].type === 'VARIANT' || kept[k]) return;
    try {
      set.deleteComponentProperty(k);
    } catch (e) {
      warn('Could not remove the property "' + k.split('#')[0] + '" of ' + plan.name + ': ' + e.message);
    }
  });
  // Last: a run stopped before this point leaves the former fingerprint, so the next run draws the set again.
  setPluginData(set, 'component', JSON.stringify({ id: plan.id, version: plan.version, fingerprint: plan.fingerprint || '' }));
  return { set: set, updated: !!existing };
}

// ---------------------------------------------------------------------------

/**
 * The variables a command creates: every token's ("Variables only"), or those the components bind
 * (`PLAN.reached`; a plan without it binds all of its variables).
 */
function variablesFor(command) {
  var all = PLAN.variables;
  if (command === 'variables' || !PLAN.reached) return all;
  var keep = {};
  PLAN.reached.forEach(function (name) { keep[name] = true; });
  var list = all.variables.filter(function (v) { return keep[v.name]; });
  var used = {};
  list.forEach(function (v) { used[v.collection] = true; });
  return { collections: all.collections.filter(function (c) { return used[c.key]; }), variables: list, skipped: all.skipped };
}

async function main() {
  figma.showUI(__html__, { width: 380, height: 560, themeColors: true, title: 'Quantum components' });
  var variablesOnly = figma.command === 'variables';
  var total = PLAN.components.reduce(function (n, c) { return n + c.variants.length; }, 0);
  var vars = variablesFor(figma.command);
  var detail = vars.variables.length + ' in ' + vars.collections.length + ' collections';
  if (variablesOnly) post({ type: 'command', command: 'variables', detail: detail });
  post({ type: 'variables', status: 'running' });
  await tick();
  variables = await syncVariables(vars, PLAN.variables.variables.map(function (v) { return v.name; }));
  try {
    await figma.loadFontAsync(FALLBACK_FONT);
  } catch (e) {
    warn('The fallback font Inter Regular is not available: a text whose font is missing cannot be drawn.');
  }
  var styles = PLAN.textStyles || [];
  await syncTextStyles(styles);
  post({ type: 'variables', status: 'done', detail: detail + ', ' + plural(styles.length, 'text style') });
  if (variablesOnly) {
    end(plural(vars.variables.length, 'variable') + ' in ' + plural(vars.collections.length, 'collection') + ', ' + plural(styles.length, 'text style') + ', no component drawn.' + (warnings.length ? ' ' + plural(warnings.length, 'warning') + ', see the console.' : ''));
    return;
  }
  var count = { done: 0, updated: 0, current: 0, failed: 0, variants: 0 };
  var last = null;
  for (var i = 0; i < PLAN.components.length; i++) {
    var component = PLAN.components[i];
    var report = function (status, drawnCount, error) {
      post({ type: 'component', id: component.id, name: component.name, status: status, drawn: drawnCount, total: component.variants.length, totalVariants: total, error: error });
    };
    report('running', 0);
    await tick();
    try {
      var result = await drawComponent(component, function (n) { report('running', n); });
      if (result.current) {
        count.current += 1;
      } else {
        if (result.updated) count.updated += 1;
        else count.done += 1;
        count.variants += component.variants.length;
        last = result.set;
      }
      report(result.current ? 'current' : result.updated ? 'updated' : 'done', component.variants.length);
    } catch (e) {
      // One component failing leaves the others to draw.
      count.failed += 1;
      warn(component.name + ' could not be drawn: ' + e.message);
      report('failed', 0, e.message);
    }
  }
  if (last) figma.viewport.scrollAndZoomIntoView([last]);
  var parts = [];
  if (count.done) parts.push(plural(count.done, 'component') + ' drawn');
  if (count.updated) parts.push(plural(count.updated, 'component') + ' updated');
  if (parts.length) parts[parts.length - 1] += ' (' + plural(count.variants, 'variant') + ')';
  if (count.current) parts.push(plural(count.current, 'component') + ' up to date');
  if (!parts.length) parts.push('no component drawn');
  if (count.failed) parts.push(count.failed + ' failed');
  parts.push(plural(vars.variables.length, 'variable'));
  parts.push(plural(styles.length, 'text style'));
  end(parts.join(', ') + '.' + (warnings.length ? ' ' + plural(warnings.length, 'warning') + ', see the console.' : ''));
}

function plural(n, word) {
  return n + ' ' + word + (n === 1 ? '' : 's');
}

/** Shows the summary in the window, which closes the plugin when its Close button is pressed. */
function end(summary, error) {
  warnings.forEach(function (w) { console.warn('Quantum: ' + w); });
  figma.ui.onmessage = function (msg) {
    if (msg && msg.type === 'close') figma.closePlugin('Quantum: ' + summary);
  };
  post({ type: 'finished', summary: summary, warnings: warnings, error: error || null });
  figma.notify('Quantum: ' + summary, { timeout: 6000 });
}

main().catch(function (e) {
  end(e.message, e.message);
});
