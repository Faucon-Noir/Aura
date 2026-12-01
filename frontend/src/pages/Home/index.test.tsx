import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '.';

const translate = (key: string) => `translated:${key}`;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: translate }),
}));

describe('HomePage', () => {
  it('renders translated home content and updates the document title', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { name: 'translated:title' })).toBeInTheDocument();
    expect(screen.getByText('translated:description')).toBeInTheDocument();
    expect(document.title).toBe('translated:title');
  });
});