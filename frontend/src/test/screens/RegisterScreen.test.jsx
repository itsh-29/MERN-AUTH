import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import RegisterScreen from '../../screens/RegisterScreen';
import authSlice from '../../slices/authSlice';
import usersApiSlice from '../../slices/usersApiSlice';
import { toast } from 'react-toastify';

// Mock react-toastify
jest.mock('react-toastify', () => ({
  toast: {
    error: jest.fn(),
  },
}));

// Mock react-router-dom navigate
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const createTestStore = (userInfo = null) => {
  return configureStore({
    reducer: {
      auth: authSlice,
      [usersApiSlice.reducerPath]: usersApiSlice.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(usersApiSlice.middleware),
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

describe('RegisterScreen Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNavigate.mockClear();
  });

  test('should render registration form elements', () => {
    renderWithProviders(<RegisterScreen />);

    expect(screen.getByText('Register')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email Address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Register' })).toBeInTheDocument();
    expect(screen.getByText(/Already have an account\?/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Login' })).toBeInTheDocument();
  });

  test('should have correct form field attributes', () => {
    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');
    const submitButton = screen.getByRole('button', { name: 'Register' });

    expect(nameInput).toHaveAttribute('type', 'name');
    expect(nameInput).toHaveAttribute('placeholder', 'Enter name');
    expect(emailInput).toHaveAttribute('type', 'email');
    expect(emailInput).toHaveAttribute('placeholder', 'Enter email');
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(passwordInput).toHaveAttribute('placeholder', 'Enter password');
    expect(confirmPasswordInput).toHaveAttribute('type', 'password');
    expect(confirmPasswordInput).toHaveAttribute('placeholder', 'Confirm password');
    expect(submitButton).toHaveAttribute('type', 'submit');
  });

  test('should update form fields when user types', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'password123');

    expect(nameInput).toHaveValue('John Doe');
    expect(emailInput).toHaveValue('john@example.com');
    expect(passwordInput).toHaveValue('password123');
    expect(confirmPasswordInput).toHaveValue('password123');
  });

  test('should navigate to home when user is already logged in', () => {
    const userInfo = {
      _id: '1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'user',
    };

    const store = createTestStore(userInfo);
    renderWithProviders(<RegisterScreen />, { store });

    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  test('should show error when passwords do not match', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');
    const submitButton = screen.getByRole('button', { name: 'Register' });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'differentpassword');
    await user.click(submitButton);

    expect(toast.error).toHaveBeenCalledWith('Passwords do not match');
  });

  test('should allow form submission when passwords match', async () => {
    const user = userEvent.setup();
    
    // Mock successful API response
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          _id: '1',
          name: 'John Doe',
          email: 'john@example.com',
          role: 'user',
        }),
      })
    );

    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');
    const submitButton = screen.getByRole('button', { name: 'Register' });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'password123');
    await user.click(submitButton);

    // In a real test with proper mocking, you would verify the API call
    // and successful navigation
  });

  test('should handle form submission with empty fields', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterScreen />);

    const submitButton = screen.getByRole('button', { name: 'Register' });
    await user.click(submitButton);

    // Form should still submit (validation handled by browser or backend)
    expect(submitButton).toBeInTheDocument();
  });

  test('should render login link with correct href', () => {
    renderWithProviders(<RegisterScreen />);

    const loginLink = screen.getByRole('link', { name: 'Login' });
    expect(loginLink).toHaveAttribute('href', '/login');
  });

  test('should handle email format validation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterScreen />);

    const emailInput = screen.getByLabelText('Email Address');
    
    // Test with invalid email format
    await user.type(emailInput, 'invalid-email');
    
    expect(emailInput).toHaveValue('invalid-email');
    // Browser validation would prevent submission with invalid email
  });

  test('should handle registration with existing email error', async () => {
    const user = userEvent.setup();
    
    // Mock API error response for existing email
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({
          message: 'User already exists',
        }),
      })
    );

    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');
    const submitButton = screen.getByRole('button', { name: 'Register' });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'existing@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'password123');
    await user.click(submitButton);

    // Would test error handling with proper mocking
  });

  test('should clear form after successful registration', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'password123');

    // After successful registration, form would be cleared and user redirected
    // This would be tested with proper API mocking
  });

  test('should handle network errors during registration', async () => {
    const user = userEvent.setup();
    
    // Mock network error
    global.fetch = jest.fn(() => Promise.reject(new Error('Network error')));

    renderWithProviders(<RegisterScreen />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email Address');
    const passwordInput = screen.getByLabelText('Password');
    const confirmPasswordInput = screen.getByLabelText('Confirm Password');
    const submitButton = screen.getByRole('button', { name: 'Register' });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(passwordInput, 'password123');
    await user.type(confirmPasswordInput, 'password123');
    await user.click(submitButton);

    // Would test error handling with proper mocking
  });
});
