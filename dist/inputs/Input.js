import { o } from "../shared/l.js";
import { Logger } from "../shared/logger.js";
import { isState, state } from "../shared/state.js";
import { EventManager } from "../shared/EventManager.js";
import { keys, values } from "../shared/object.js";
import { toFn } from "../shared/toFn.js";
import { create } from "../shared/create.js";
import { titleText } from "../shared/titleText.js";

//#region src/inputs/Input.ts
const INPUT_TYPE_MAP = Object.freeze({
	InputText: "TextInputOptions",
	InputTextArea: "TextAreaInputOptions",
	InputNumber: "NumberInputOptions",
	InputColor: "ColorInputOptions",
	InputSelect: "SelectInputOptions",
	InputButton: "ButtonInputOptions",
	InputButtonGrid: "ButtonGridInputOptions",
	InputSwitch: "SwitchInputOptions",
	InputArray: "ArrayInputOptions",
	InputElement: "ElementInputOptions",
	InputBezier: "BezierInputOptions",
	InputGradient: "GradientInputOptions"
});
const INPUT_TYPES = Object.freeze(keys(INPUT_TYPE_MAP));
const INPUT_OPTION_TYPES = Object.freeze(values(INPUT_TYPE_MAP));
/**
* An input that can be added to a {@link Folder}.  This class is extended by all
* {@link ValidInput} classes. Inputs occupy a single row in a folder, and are in charge of
* managing a single state value.  Inputs often combine multiple controllers to provide a rich
* user interface for interacting with the input's value.
*
* @template TValueType - The type of value this input manages.
* @template TOptions - The options object for this input, determined by the input class
* responsible for the {@link TValueType}.
* @template TElements - A map of all HTMLElement's created by this input.
* @template TEvents - A map of all events emitted by this input.
* @template TType - A string-literal type brand.  Identical to the input class name.
*/
var Input = class Input {
	/**
	* The options object used to create this input.  More specifically, the input's default
	* options merged with the options passed by the consumer.
	*/
	opts;
	/**
	* Unique identifier for the input. Also used for saving and loading presets.
	* @default `<folder_title>:<input_type>:<input_title>`
	*/
	id;
	/**
	* Whether the input was initialized with a bind target/key.
	* @default false
	*/
	bound = false;
	/**
	* All HTMLElement's created by this input.
	*/
	elements = { controllers: {} };
	/**
	* Whether the controllers should bubble their events up to the input and it's listeners.
	* If false, the next update will be silent, after which the flag will be reset to true.
	*/
	bubble = false;
	_title = "";
	_index;
	_description = () => "";
	_hidden;
	_disabled;
	static DISABLED_DESCRIPTION = "🚫 disabled";
	/**
	* Prevents the input from registering commits to undo history until
	* {@link unlock} is called.
	*/
	_undoLock = false;
	/**
	* The commit object used to store the initial value of the input when
	* {@link lock} is called.
	*/
	lockCommit = {};
	/**
	* How many {@link refresh}es have emitted, so a refresh can tell its read of the binding
	* re-entered it.
	*/
	_refreshes = 0;
	/**
	* The input's {@link EventManager}.
	*/
	_dirty;
	_evm = new EventManager(["change", "refresh"]);
	listen = this._evm.listen.bind(this._evm);
	on = this._evm.on.bind(this._evm);
	__log;
	constructor(options, folder) {
		this.folder = folder;
		this.opts = options;
		this.opts.saveable ??= true;
		this.opts.resettable ??= true;
		this.id = this.opts.presetId ?? `${folder.presetId}_${this.opts.title}__${this.opts.__type}`;
		this.__log = new Logger(`SuperInput${this.opts.__type.replaceAll(/Options|Input/g, "")} ${this.opts.title}`, { fg: "skyblue" });
		this.__log.fn("super constructor").debug({
			presetId: this.id,
			options,
			this: this
		});
		this._title = this.opts.title ?? "";
		this._description = typeof this.opts.description === "function" ? this.opts.description : typeof this.opts.description === "string" ? () => `${this.opts.description}` : () => this.disabled ? Input.DISABLED_DESCRIPTION : "";
		this._disabled = typeof this.opts.disabled === "function" ? this.opts.disabled : typeof this.opts.disabled === "boolean" ? () => !!this.opts.disabled : () => this.elements.container.classList.contains("disabled");
		this._hidden = typeof this.opts.hidden === "function" ? this.opts.hidden : typeof this.opts.hidden === "boolean" ? () => !!this.opts.hidden : () => this.elements.container.classList.contains("hidden");
		this._index = this.opts.order ?? this.folder.inputs.size;
		this._index += 1;
		this._dirty = () => this.value !== this.initialValue;
		this.bound = "binding" in this.opts;
		this.elements.container = create("div", {
			classes: ["gooey-input-container"],
			parent: this.folder.elements.content
		});
		if (!this.title) {
			this.element.style.setProperty("--gooey-input-section-1_width", "0px");
			this.elements.container.classList.add("gooey-input-untitled");
		}
		const drawerToggleOptions = {
			classes: ["gooey-input-drawer-toggle"],
			parent: this.elements.container,
			tooltip: {
				text: this._description,
				placement: "left",
				delay: 0,
				offsetX: "-4px",
				...this.opts.tooltipOptions,
				style: () => ({
					"text-align": "left",
					"padding-left": "8px",
					...this.folder.gooey?._getStyles()
				})
			}
		};
		if (this.opts.description) drawerToggleOptions.classes.push("has-description");
		this.elements.drawerToggle = create("div", drawerToggleOptions);
		this.elements.title = create("div", {
			classes: ["gooey-input-title"],
			parent: this.elements.container,
			innerHTML: titleText(this.title)
		});
		this.elements.content = create("div", {
			classes: ["gooey-input-content"],
			parent: this.elements.container
		});
		this.elements.resetBtn = create("div", {
			classes: ["gooey-input-reset-btn"],
			parent: this.elements.title,
			tooltip: {
				text: !this.opts.resettable ? void 0 : () => {
					let text = this.initialValue;
					if (typeof text === "object") switch (this.__type) {
						case "InputSelect":
							if ("labelKey" in this.opts) {
								text = text[this.opts.labelKey];
								break;
							}
							if ("label" in text) {
								text = text.label;
								break;
							}
						case "InputColor": if ("hex" in text) {
							text = text[this.mode];
							if (CSS.supports("color", text)) return `Reset · <em style="color:${text}">${text}</em>`;
							break;
						}
						default: try {
							text = JSON.stringify(text);
						} catch (e) {
							console.error(e, {
								text,
								this: this
							});
							throw new Error(e);
						}
					}
					else if (typeof text === "boolean") {
						if (this.__type === "InputSwitch") {
							text = `${text}`;
							text = this.opts.labels?.[text].state ?? text;
							return `Reset · <em>${text}</em>`;
						}
					}
					return `Reset · <em style="opacity:0.5;">${text}</em>`;
				},
				placement: "left",
				delay: 0,
				style: this.folder.gooey?._getStyles
			},
			onclick: () => {
				this.__log.fn("reset").debug("resetting to initial value", this.initialValue);
				this.set(this.initialValue);
			}
		});
		this.elements.drawer = create("div", {
			classes: ["gooey-input-drawer"],
			parent: this.elements.content
		});
		this._evm.listen(this.elements.drawerToggle, "click", () => {
			console.log(this);
		});
		if ("onChange" in options) this._evm.on("change", options.onChange);
		this.index = this.index;
		this._refreshHidden();
		setTimeout(() => {
			this._refreshDisabled();
			if (this.description) this.elements.drawerToggle.classList.add("has-description");
		}, 1);
	}
	get value() {
		return this.state.value;
	}
	set value(v) {
		this.state.set(v);
	}
	/**
	* The title displayed on this Input's label.
	*/
	get title() {
		return this._title;
	}
	set title(v) {
		this._title = v;
		this.elements.title.innerHTML = titleText(v);
	}
	/**
	* The main Element.  Usually a container div for the rest of the Input's
	* {@link Input.elements|`elements`}.
	*/
	get element() {
		return this.elements.container;
	}
	/**
	* The index of the input in the folder relative to other inputs.  Setting or changing this
	* value will update the input's {@link element|`element`}'s order style property.
	*/
	get index() {
		return this._index;
	}
	set index(v) {
		this._index = v;
		this.elements.container.style.order = v.toString();
	}
	get undoManager() {
		return this.folder.gooey?._undoManager;
	}
	/**
	* The description of the input, displayed when hovering over the thin
	* tab element found on the far left of the input's row.
	*/
	get description() {
		return this._description();
	}
	set description(v) {
		this._description = toFn(v);
		this.elements.drawerToggle.classList.add("has-description");
		this.elements.drawerToggle.tooltip.text = v;
	}
	/**
	* Whether the input is disabled (non-interactive / dimmed).
	*
	* For dynamic disabled states, assign this to a function and it will be called whenever
	* {@link refresh} is called.  Keep in mind that calling {@link enable} or {@link disable}
	* will not prevent a dynamic disabled state function from running on the next {@link refresh}.
	*/
	get disabled() {
		return this.elements.container.classList.contains("disabled");
	}
	set disabled(v) {
		if (typeof v === "function") this._disabled = v;
		this._refreshDisabled(toFn(v)());
		if (this.description === Input.DISABLED_DESCRIPTION) this.elements.drawerToggle.classList.add("has-description");
		else if (this.description !== "") this.elements.drawerToggle.classList.remove("has-description");
	}
	/**
	* Disables the input and any associated controllers. A disabled input can't be interacted
	* with, and its state can't be changed.
	*/
	disable() {
		this.disabled = true;
		return this;
	}
	/**
	* Removes the disabled state from the input and any associated controllers.
	*/
	enable() {
		this.disabled = false;
		return this;
	}
	/**
	* Updates the disabled state of the input container and the main input element if it exists.
	*/
	_refreshDisabled(disabled = this._disabled()) {
		this.element.toggleAttribute("disabled", disabled);
		this.element.classList.toggle("disabled", disabled);
		if ("input" in this.elements.controllers) {
			const input = this.elements.controllers["input"];
			if (input instanceof HTMLInputElement) input.disabled = disabled;
		}
	}
	/**
	* Completely hides the Input from view when set to `true`.
	*/
	get hidden() {
		return this.elements.container.classList.contains("hidden");
	}
	set hidden(v) {
		this._hidden = toFn(v);
		this._refreshHidden();
	}
	/**
	* Updates the hidden state of the input container.
	*/
	_refreshHidden(hidden = this._hidden()) {
		this.elements.container.classList.toggle("hidden", hidden);
	}
	/**
	* Wether the current state value differs from the initial state value.
	* @internal
	*/
	get dirty() {
		return this._dirty();
	}
	resolveState(opts) {
		if (opts.binding) {
			const s = state(opts.binding.target[opts.binding.key]);
			this._evm.add(s.subscribe((v) => {
				opts.binding.target[opts.binding.key] = v;
			}));
			return s;
		} else return state(opts.value);
	}
	resolveInitialValue(opts) {
		const value = opts.binding ? opts.binding.target[opts.binding.key] : opts.value;
		return isState(value) ? value.value : value;
	}
	/**
	* Called from subclasses at the end of their `set` method to emit the `change` event.
	*/
	emit(event, v = this.state.value) {
		if (this.opts.resettable) this.elements.resetBtn.classList.toggle("dirty", this._dirty());
		this._evm.emit(event, v);
		if (event === "change") this.folder.evm.emit("change", this);
		return this;
	}
	/**
	* Prevents the input from registering undo history, storing the initial
	* for the eventual commit in {@link unlock}.
	*/
	lock = (from = this.state.value) => {
		this._undoLock = true;
		this.lockCommit.from = from;
		this.__log.fn(o("lock")).debug("lockCommit:", this.lockCommit);
	};
	/**
	* Unlocks commits and saves the current commit stored in lock.
	*/
	unlock = (commit) => {
		this.__log.fn(o("unlock")).debug("commit", {
			commit,
			lockCommit: this.lockCommit
		});
		commit ??= {};
		commit.target ??= this;
		commit.to ??= this.state.value;
		commit.from ??= this.lockCommit.from;
		this._undoLock = false;
		this.commit(commit);
	};
	#isUndoable() {
		let folder = this.folder;
		for (;;) {
			if (folder.undoable === false) return false;
			if (folder.isRoot) return true;
			folder = folder.parentFolder;
		}
	}
	/**
	* Commits a change to the input's value to the undo manager.
	*/
	commit(commit) {
		commit.from ??= this.state.value;
		commit.target ??= this;
		if (!this.#isUndoable()) {
			this.__log.fn("commit").debug("skipped commit for non-undoable folder input");
			return;
		}
		if (this._undoLock) {
			this.__log.fn("commit").debug("prevented commit while locked");
			return;
		}
		this.__log.fn("commit").debug("commited", commit);
		this.undoManager?.commit(commit);
	}
	/**
	* Refreshes the value of any controllers to match the current input state.
	*/
	refresh(v = this.state.value) {
		this._refreshDisabled();
		this._refreshHidden();
		const refreshes = this._refreshes;
		const before = this.state.value;
		this.readBinding();
		if (this._refreshes !== refreshes || this.state.value !== before) return this;
		if (this.opts.resettable) this.elements.resetBtn.classList.toggle("dirty", this._dirty());
		this._refreshes++;
		this._evm.emit("refresh", v);
		return this;
	}
	/**
	* Reads the bound field into state on {@link refresh}, so a write to the target from outside
	* gooey lands.
	*/
	readBinding() {
		if (this.opts.binding) this.state.set(this.opts.binding.target[this.opts.binding.key]);
	}
	save(overrides = {}) {
		if (this.opts.saveable !== true) throw new Error("Attempted to save unsaveable Input: " + this.title);
		const preset = {
			__type: INPUT_TYPE_MAP[this.__type],
			title: this.title,
			value: this.state.value,
			disabled: this.disabled,
			presetId: this.id,
			hidden: this.hidden,
			order: this.index,
			resettable: this.opts.resettable ?? true
		};
		this.__log.fn("save").debug(preset);
		return Object.assign(preset, overrides);
	}
	load(json) {
		const data = typeof json === "string" ? JSON.parse(json) : json;
		this.id = data.presetId;
		this.disabled = data.disabled;
		this.hidden = data.hidden;
		this.initialValue = data.value;
		this.set(data.value);
	}
	dispose() {
		this.__log.fn("dispose").debug(this);
		this._evm.dispose();
	}
};

//#endregion
export { Input };
//# sourceMappingURL=Input.js.map