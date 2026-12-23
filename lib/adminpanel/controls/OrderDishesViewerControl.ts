import { adminModuleUrl } from "../adminModules";

type Config = Record<string, string | string[] | object | number | boolean>;
type ControlType = "jsonEditor";
type Path = {
  jsPath: {
    dev: string;
    production: string;
  };
  cssPath: string;
};
type AdminizerLike = {
  config: {
    routePrefix?: string;
  };
};

export class OrderDishesViewerControl {
  readonly name: string = "order-dishes-viewer";
  readonly type: ControlType = "jsonEditor";
  readonly path: Path;
  readonly config: Config = {
    readOnly: true,
  };

  constructor(adminizer: AdminizerLike) {
    const routePrefix = adminizer?.config?.routePrefix || "/admin";
    this.path = {
      cssPath: "",
      jsPath: {
        dev: adminModuleUrl("OrderDishesViewer"),
        production: adminModuleUrl("OrderDishesViewer"),
      },
    };
    void routePrefix;
  }

  getConfig(): Config {
    return this.config;
  }

  getJsPath(): string {
    return process.env.VITE_ENV === "dev"
      ? this.path.jsPath.dev
      : this.path.jsPath.production;
  }

  getCssPath(): string | undefined {
    return undefined;
  }

  getName(): string {
    return this.name;
  }
}
