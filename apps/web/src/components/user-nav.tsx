'use client';

import { useSupabase } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toaster';
import {
    ChevronDown,
    History,
    Loader2,
    LogOut,
    Settings
} from 'lucide-react';
import { useState } from 'react';

export function UserNav() {
  const { user, supabase, loading } = useSupabase();
  const { addToast } = useToast();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      
      addToast({
        title: 'Signed out successfully',
        description: 'You have been logged out of your account.',
      });
      
      // Close dropdown
      setShowDropdown(false);
      
    } catch (error) {
      addToast({
        title: 'Sign out failed',
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: 'destructive',
      });
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Don't render anything while loading
  if (loading) {
    return (
      <div className="flex items-center space-x-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  // Show sign in button if user is not logged in
  if (!user) {
    return (
      <div className="flex items-center space-x-2">
        <Button variant="ghost" size="sm" asChild>
          <a href="/">Sign In</a>
        </Button>
        <Button size="sm" asChild>
          <a href="/test">Test App</a>
        </Button>
      </div>
    );
  }

  const userDisplayName = user.email?.split('@')[0] || 'User';
  const userInitials = userDisplayName.substring(0, 2).toUpperCase();

  return (
    <div className="relative">
      <Button
        variant="ghost"
        className="flex items-center space-x-2 h-8 px-3"
        onClick={() => setShowDropdown(!showDropdown)}
      >
        <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-medium">
          {userInitials}
        </div>
        <span className="text-sm font-medium hidden sm:inline-block">
          {userDisplayName}
        </span>
        <ChevronDown className="w-3 h-3" />
      </Button>

      {showDropdown && (
        <>
          {/* Backdrop */}
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setShowDropdown(false)}
          />
          
          {/* Dropdown menu */}
          <div className="absolute right-0 mt-2 w-56 bg-background border rounded-lg shadow-lg z-50">
            <div className="p-3 border-b">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm flex items-center justify-center font-medium">
                  {userInitials}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {userDisplayName}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {user.email}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-1">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start h-9"
                asChild
              >
                <a href="/history" onClick={() => setShowDropdown(false)}>
                  <History className="w-4 h-4 mr-2" />
                  Upload History
                </a>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start h-9"
                onClick={() => setShowDropdown(false)}
                asChild
              >
                <a href="/test">
                  <Settings className="w-4 h-4 mr-2" />
                  Test Components
                </a>
              </Button>

              <div className="border-t my-1" />

              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start h-9 text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4 mr-2" />
                )}
                {isLoggingOut ? 'Signing out...' : 'Sign Out'}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
