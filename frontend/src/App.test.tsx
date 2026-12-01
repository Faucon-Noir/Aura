import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const { getHello } = vi.hoisted(() => ({
  getHello: vi.fn(),
}));

const translate = (key: string) => `translated:${key}`;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: translate }),
}));

vi.mock('./pages/Pages', () => ({
  default: () => <div>Application pages</div>,
}));

vi.mock('./utils/api', () => ({
  helloApi: { getHello },
}));

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getHello.mockResolvedValue({ data: { message: 'Hello from Aura 🚀' } });
  });

  it('sets the title and calls the initial hello endpoint', async () => {
    render(<App />);

    expect(screen.getByText('Application pages')).toBeInTheDocument();
    expect(document.title).toBe('translated:title');
    await waitFor(() => expect(getHello).toHaveBeenCalledTimes(1));
  });
});