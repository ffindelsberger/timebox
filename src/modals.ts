import { Modal, Setting, type App } from "obsidian";

export class TitleModal extends Modal {
  private resolve: (title: string | null) => void = () => {};
  private title = "";
  private submitted = false;

  constructor(app: App) {
    super(app);
  }

  ask(): Promise<string | null> {
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.open();
    });
  }

  onOpen() {
    this.setTitle("New time box");
    new Setting(this.contentEl).setName("Title").addText((text) => {
      text.setPlaceholder("What is this time box for?").onChange((value) => (this.title = value));
      text.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          this.submit();
        }
      });
      window.setTimeout(() => text.inputEl.focus());
    });
    new Setting(this.contentEl).addButton((button) =>
      button
        .setButtonText("Create")
        .setCta()
        .onClick(() => this.submit()),
    );
  }

  onClose() {
    this.contentEl.empty();
    this.resolve(this.submitted ? this.title.trim() : null);
  }

  private submit() {
    this.submitted = true;
    this.close();
  }
}

export class ConfirmModal extends Modal {
  private resolve: (confirmed: boolean) => void = () => {};
  private confirmed = false;

  constructor(
    app: App,
    private readonly message: string,
  ) {
    super(app);
  }

  ask(): Promise<boolean> {
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.open();
    });
  }

  onOpen() {
    this.contentEl.createEl("p", { text: this.message });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) =>
        button
          .setButtonText("Delete")
          .setWarning()
          .onClick(() => {
            this.confirmed = true;
            this.close();
          }),
      );
  }

  onClose() {
    this.contentEl.empty();
    this.resolve(this.confirmed);
  }
}
