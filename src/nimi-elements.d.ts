import type {
  NimiModelPillIntrinsicProps,
  NimiShellIntrinsicProps,
} from '@nimiplatform/app-shell';
import type { HortusFoxHostBridge } from './hortusfox/types';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'nimi-shell': NimiShellIntrinsicProps;
      'nimi-model-pill': NimiModelPillIntrinsicProps;
    }
  }
}

declare global {
  interface Window {
    hortusfoxNimiHost?: HortusFoxHostBridge;
  }
}

export {};
