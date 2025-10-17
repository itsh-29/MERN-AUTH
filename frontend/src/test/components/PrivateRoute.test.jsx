import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import PrivateRoute from '../../components/PrivateRoute';
import authSlice from '../../slices/authSlice';

// Mock component for testing Outlet
const MockChildComponent = () => <div data-testid="protected-content">Protected Content</div>;

const createTestStore = (userInfo = null) => {
  return configureStore({
    reducer: {
      auth: authSlice,
    },
    preloadedState: {
      auth: {
        userInfo,
      },
    },
  });
};

const renderWithProviders = (ui, { store = createTestStore(), ...renderOptions } = {}) => {
  const Wrapper = ({ children }) => (
    <Provider store={store}>
      <BrowserRouter>{children}</BrowserRouter>
    </Provider>
  );

  return render(ui, { wrapper: Wrapper, ...renderOptions });
};

// Mock Navigate component
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  Navigate: ({ to, replace }) => (
    <div data-testid="navigate" data-to={to} data-replace={replace}>
      Navigate to {to}
    </div>
  ),
  Outlet: ({ children }) => <MockChildComponent />,
}));

describe('PrivateRoute Component', () => {
  test('should render protected content when user is authenticated', () => {
    const userInfo = {
      _id: '1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'user',
    };

    const store = createTestStore(userInfo);

    renderWithProviders(<PrivateRoute />, { store });

    expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument();
  });

  test('should redirect to login when user is not authenticated', () => {
    const store = createTestStore(null);

    renderWithProviders(<PrivateRoute />, { store });

    expect(screen.getByTestId('navigate')).toBeInTheDocument();
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/login');
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-replace', 'true');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  test('should redirect to login when userInfo is empty object', () => {
    const store = createTestStore({});

    renderWithProviders(<PrivateRoute />, { store });

    expect(screen.getByTestId('navigate')).toBeInTheDocument();
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/login');
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-replace', 'true');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  test('should render protected content for admin user', () => {
    const userInfo = {
      _id: '1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
    };

    const store = createTestStore(userInfo);

    renderWithProviders(<PrivateRoute />, { store });

    expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument();
  });

  test('should handle undefined userInfo in state', () => {
    const store = createTestStore(undefined);

    renderWithProviders(<PrivateRoute />, { store });

    expect(screen.getByTestId('navigate')).toBeInTheDocument();
    expect(screen.getByTestId('navigate')).toHaveAttribute('data-to', '/login');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });
});
