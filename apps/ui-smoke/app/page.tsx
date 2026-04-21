"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@modules-fm/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@modules-fm/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@modules-fm/ui/components/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@modules-fm/ui/components/form";
import { Input } from "@modules-fm/ui/components/input";
import { Label } from "@modules-fm/ui/components/label";
import { Textarea } from "@modules-fm/ui/components/textarea";

const schema = z.object({
  email: z.string().email("Not an email"),
  message: z.string().min(3, "Too short"),
});

type FormValues = z.infer<typeof schema>;

function ButtonGallery() {
  return (
    <div className="flex flex-wrap gap-3" data-testid="button-gallery">
      <Button>Default</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="link">Link</Button>
      <Button size="sm">Small</Button>
      <Button size="lg">Large</Button>
    </div>
  );
}

function FormDemo() {
  const [submitted, setSubmitted] = useState<FormValues | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", message: "" },
  });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => setSubmitted(values))}
        className="space-y-4"
        data-testid="form-demo"
      >
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input placeholder="you@example.com" {...field} />
              </FormControl>
              <FormDescription>Where we'll reach you.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Message</FormLabel>
              <FormControl>
                <Textarea placeholder="Say hi" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Submit</Button>
        {submitted && (
          <p data-testid="form-result" className="text-sm text-muted-foreground">
            Got: {submitted.email} / {submitted.message}
          </p>
        )}
      </form>
    </Form>
  );
}

export default function App() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 p-8" data-testid="smoke-root">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          @modules-fm/ui smoke test
        </h1>
        <p className="text-muted-foreground">
          Renders every primitive installed in update_07 to confirm Tailwind
          tokens + imports resolve.
        </p>
      </header>

      <Card data-testid="card-demo">
        <CardHeader>
          <CardTitle>Card primitive</CardTitle>
          <CardDescription>
            Surfaces (bg-card, border, shadow) should render.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ButtonGallery />
        </CardContent>
        <CardFooter className="flex gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Open dialog</Button>
            </DialogTrigger>
            <DialogContent data-testid="dialog-content">
              <DialogHeader>
                <DialogTitle>Hello from a Radix dialog</DialogTitle>
                <DialogDescription>
                  If you can read this, the portal, overlay and dismiss button
                  all work.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" placeholder="Alpha Centauri" />
              </div>
              <DialogFooter>
                <Button>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardFooter>
      </Card>

      <section className="space-y-3">
        <h2 className="text-xl font-medium">Form + validation</h2>
        <FormDemo />
      </section>
    </main>
  );
}
