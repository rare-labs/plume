fetch("/never")
  .then(async (response) => {
    const reader = response.body.getReader();
    for (;;) {
      const { done } = await reader.read();
      if (done) break;
    }
  })
  .catch(() => {});
